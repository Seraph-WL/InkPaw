//! An optional, loopback-only OBS browser source. No frame or input event is written to disk.
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

const MAX_PNG: usize = 8 * 1024 * 1024;
const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
const TIMEOUT: Duration = Duration::from_secs(2);
const PAGE: &str = r#"<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>墨爪 OBS</title>
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}img{width:100%;height:100%;object-fit:contain;display:block}img:not([src]){display:none}</style>
<img alt=""><script>
const image = document.querySelector('img');
let current;
async function poll() {
  let next;
  try {
    const frame = await fetch('frame.png', {cache:'no-store'});
    if (frame.status === 200) next = URL.createObjectURL(await frame.blob());
  } catch (_) {}
  if (next) image.src = next;
  else image.removeAttribute('src');
  if (current) URL.revokeObjectURL(current);
  current = next;
  setTimeout(poll, next ? 80 : 250);
}
poll();
</script></html>"#;

#[derive(Default)]
struct Frames {
    latest: Option<Arc<[u8]>>,
    last_request: Option<Instant>,
    // Each worker owns one stream. A second handle lets Stop immediately wake any pending I/O.
    clients: [Option<TcpStream>; 8],
    stopped: bool,
}

pub struct ObsServer {
    pub port: u16,
    pub token: String,
    frames: Arc<Mutex<Frames>>,
    listener: Option<JoinHandle<()>>,
}

impl ObsServer {
    pub fn start(preferred_port: u16, saved_token: Option<&str>) -> io::Result<Self> {
        let token = match saved_token {
            None => new_token()?,
            Some(token)
                if token.len() == 32
                    && token
                        .bytes()
                        .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) =>
            {
                token.to_owned()
            }
            Some(_) => {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidInput,
                    "OBS 地址令牌无效",
                ))
            }
        };
        let socket = TcpListener::bind((Ipv4Addr::LOCALHOST, preferred_port))?;
        let port = socket.local_addr()?.port();
        let frames = Arc::new(Mutex::new(Frames::default()));
        let state = Arc::clone(&frames);
        let secret: Arc<str> = token.as_str().into();
        let listener = thread::Builder::new()
            .name("obs-listener".into())
            .spawn(move || {
                let mut workers: Vec<JoinHandle<()>> = Vec::new();
                loop {
                    let result = socket.accept();
                    let mut shared = state.lock().unwrap();
                    if shared.stopped {
                        break;
                    }
                    let (stream, _) = match result {
                        Ok(pair) => pair,
                        Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                        Err(_) => {
                            drop(shared);
                            thread::sleep(Duration::from_millis(50));
                            continue;
                        }
                    };
                    let Some(slot) = shared.clients.iter().position(Option::is_none) else {
                        continue;
                    };
                    let Ok(handle) = stream.try_clone() else {
                        continue;
                    };
                    shared.clients[slot] = Some(handle);
                    drop(shared);
                    let worker_state = Arc::clone(&state);
                    let worker_secret = Arc::clone(&secret);
                    let worker = thread::Builder::new()
                        .name("obs-http".into())
                        .spawn(move || {
                            let _ = serve(stream, port, &worker_secret, &worker_state);
                            worker_state.lock().unwrap().clients[slot] = None;
                        });
                    workers.retain(|handle| !handle.is_finished());
                    match worker {
                        Ok(handle) => workers.push(handle),
                        Err(_) => state.lock().unwrap().clients[slot] = None,
                    }
                }
                // Close accepted sockets as well as the listener before the saved port is reused.
                for worker in workers {
                    let _ = worker.join();
                }
            })?;
        Ok(Self {
            port,
            token,
            frames,
            listener: Some(listener),
        })
    }

    pub fn url(&self) -> String {
        format!("http://127.0.0.1:{}/{}/", self.port, self.token)
    }

    pub fn has_recent_client(&self) -> bool {
        self.frames
            .lock()
            .unwrap()
            .last_request
            .is_some_and(|t| t.elapsed() < Duration::from_secs(3))
    }

    pub fn publish_png(&self, png: Vec<u8>) -> bool {
        if png.len() > MAX_PNG || !png.starts_with(PNG_SIGNATURE) {
            return false;
        }
        let mut shared = self.frames.lock().unwrap();
        if shared.stopped {
            return false;
        }
        shared.latest = Some(png.into());
        true
    }

    pub fn publish_data_url(&self, url: &str) -> bool {
        let Some(encoded) = url.strip_prefix("data:image/png;base64,") else {
            return false;
        };
        decode_png_base64(encoded).is_some_and(|png| self.publish_png(png))
    }
}

impl Drop for ObsServer {
    fn drop(&mut self) {
        {
            let mut shared = self.frames.lock().unwrap();
            shared.stopped = true;
            shared.latest = None;
            shared.last_request = None;
            for stream in shared.clients.iter().flatten() {
                let _ = stream.shutdown(Shutdown::Both);
            }
        }
        // Wake blocking accept. The port has no idle polling timer.
        let address = SocketAddr::from((Ipv4Addr::LOCALHOST, self.port));
        let _ = TcpStream::connect_timeout(&address, Duration::from_millis(200));
        if let Some(listener) = self.listener.take() {
            let _ = listener.join();
        }
    }
}

fn serve(mut stream: TcpStream, port: u16, token: &str, state: &Mutex<Frames>) -> io::Result<()> {
    stream.set_read_timeout(Some(TIMEOUT))?;
    stream.set_write_timeout(Some(TIMEOUT))?;
    let Some(header) = read_header(&mut stream)? else {
        return Ok(());
    };
    let mut lines = header.split("\r\n");
    let mut first = lines.next().unwrap_or_default().split(' ');
    let (Some(method), Some(path), Some("HTTP/1.0" | "HTTP/1.1"), None) =
        (first.next(), first.next(), first.next(), first.next())
    else {
        return reply(&mut stream, "400 Bad Request", "", &[]);
    };
    let expected_host = format!("127.0.0.1:{port}");
    let mut has_host = false;
    for line in lines {
        let Some((name, value)) = line.split_once(':') else {
            return reply(&mut stream, "400 Bad Request", "", &[]);
        };
        if name.is_empty() || name.bytes().any(|b| b.is_ascii_whitespace()) {
            return reply(&mut stream, "400 Bad Request", "", &[]);
        }
        if name.eq_ignore_ascii_case("host") {
            if has_host || value.trim_matches([' ', '\t']) != expected_host {
                return reply(&mut stream, "400 Bad Request", "", &[]);
            }
            has_host = true;
        }
    }
    if !has_host {
        return reply(&mut stream, "400 Bad Request", "", &[]);
    }
    if method != "GET" {
        return reply(&mut stream, "405 Method Not Allowed", "", &[]);
    }
    let root = format!("/{token}/");
    let image = match path.strip_prefix(&root) {
        Some("") => false,
        Some("frame.png") => true,
        _ => return reply(&mut stream, "404 Not Found", "", &[]),
    };
    let frame = {
        let mut shared = state.lock().unwrap();
        if shared.stopped {
            return Ok(());
        }
        shared.last_request = Some(Instant::now());
        shared.latest.clone()
    };
    if !image {
        reply(
            &mut stream,
            "200 OK",
            "text/html; charset=utf-8",
            PAGE.as_bytes(),
        )
    } else if let Some(png) = frame {
        reply(&mut stream, "200 OK", "image/png", &png)
    } else {
        reply(&mut stream, "204 No Content", "", &[])
    }
}

fn read_header(stream: &mut TcpStream) -> io::Result<Option<String>> {
    let start = Instant::now();
    let mut bytes = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    while bytes.len() < 8192 && start.elapsed() < TIMEOUT {
        let n = stream.read(&mut chunk)?;
        if n == 0 {
            return Ok(None);
        }
        let from = bytes.len().saturating_sub(3);
        bytes.extend_from_slice(&chunk[..n]);
        if let Some(i) = bytes[from..].windows(4).position(|w| w == b"\r\n\r\n") {
            let end = from + i;
            if end + 4 > 8192 {
                return Ok(None);
            }
            bytes.truncate(end);
            return Ok(String::from_utf8(bytes).ok());
        }
    }
    Ok(None)
}

fn reply(stream: &mut TcpStream, status: &str, content_type: &str, body: &[u8]) -> io::Result<()> {
    let content_type = if content_type.is_empty() {
        "text/plain"
    } else {
        content_type
    };
    let length = if status.starts_with("204 ") {
        String::new()
    } else {
        format!("Content-Length: {}\r\n", body.len())
    };
    let allow = if status.starts_with("405 ") {
        "Allow: GET\r\n"
    } else {
        ""
    };
    let policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src blob:; frame-ancestors 'none'";
    let header = format!("HTTP/1.1 {status}\r\nContent-Type: {content_type}\r\n{length}{allow}Cache-Control: no-store\r\nConnection: close\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: {policy}\r\n\r\n");
    stream.write_all(header.as_bytes())?;
    stream.write_all(body)
}

// The host receives the canvas data URL from WebView2. Decode its standard, padded base64
// alphabet directly into the bounded PNG buffer without pulling in another dependency.
fn decode_png_base64(encoded: &str) -> Option<Vec<u8>> {
    fn digit(b: u8) -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let bytes = encoded.as_bytes();
    if bytes.is_empty() || bytes.len() > MAX_PNG.div_ceil(3) * 4 || bytes.len() % 4 != 0 {
        return None;
    }
    let mut out = Vec::with_capacity(bytes.len() / 4 * 3);
    let count = bytes.len() / 4;
    for (i, group) in bytes.chunks_exact(4).enumerate() {
        let a = digit(group[0])?;
        let b = digit(group[1])?;
        out.push((a << 2) | (b >> 4));
        if group[2] == b'=' && group[3] == b'=' && i + 1 == count && b & 15 == 0 {
            break;
        }
        let c = digit(group[2])?;
        out.push((b << 4) | (c >> 2));
        if group[3] == b'=' && i + 1 == count && c & 3 == 0 {
            break;
        }
        out.push((c << 6) | digit(group[3])?);
    }
    Some(out)
}

pub(crate) fn new_token() -> io::Result<String> {
    let mut bytes = [0; 16];
    #[cfg(windows)]
    {
        #[link(name = "bcrypt")]
        extern "system" {
            fn BCryptGenRandom(
                algorithm: *mut std::ffi::c_void,
                buffer: *mut u8,
                length: u32,
                flags: u32,
            ) -> i32;
        }
        // BCRYPT_USE_SYSTEM_PREFERRED_RNG with a null algorithm handle.
        let status = unsafe {
            BCryptGenRandom(
                std::ptr::null_mut(),
                bytes.as_mut_ptr(),
                bytes.len() as u32,
                2,
            )
        };
        if status < 0 {
            return Err(io::Error::other("无法生成本机令牌"));
        }
    }
    #[cfg(not(windows))]
    std::fs::File::open("/dev/urandom")?.read_exact(&mut bytes)?;
    Ok(bytes.iter().map(|b| format!("{b:02x}")).collect())
}
