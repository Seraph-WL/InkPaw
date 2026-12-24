//! Optional, independent loopback endpoint. Only validated state can enter the UI queue.
use serde_json::{json, Value};
use std::{
    io::{self, Read, Write},
    net::{Ipv4Addr, Shutdown, TcpListener, TcpStream},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, SyncSender},
        Arc,
    },
    thread,
    time::{Duration, Instant},
};

pub struct Server {
    pub port: u16,
    pub token: String,
    pub relay_token: String,
    pub seen: std::collections::BTreeSet<String>,
    pub events: Receiver<Value>,
    stopped: Arc<AtomicBool>,
}

impl Server {
    pub fn start(port: u16, saved: Option<&str>) -> io::Result<Self> {
        let token = match saved {
            Some(t) if t.len() == 32 && t.bytes().all(|b| b.is_ascii_hexdigit()) => t.to_owned(),
            _ => crate::obs::new_token()?,
        };
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port))?;
        let port = listener.local_addr()?.port();
        let stopped = Arc::new(AtomicBool::new(false));
        let stop = stopped.clone();
        let secret = token.clone();
        let relay_token = crate::obs::new_token()?;
        let relay = relay_token.clone();
        let (tx, events) = mpsc::sync_channel(32);
        thread::Builder::new()
            .name("inkpaw-agent".into())
            .spawn(move || {
                for request in listener.incoming() {
                    if stop.load(Ordering::Acquire) {
                        break;
                    }
                    let Ok(mut stream) = request else {
                        break;
                    };
                    if stream
                        .peer_addr()
                        .is_ok_and(|peer| peer.ip() == Ipv4Addr::LOCALHOST)
                    {
                        let _ = serve(&mut stream, port, &secret, &relay, &tx);
                    }
                }
            })?;
        Ok(Self {
            port,
            token,
            relay_token,
            seen: Default::default(),
            events,
            stopped,
        })
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::Release);
        // Wake a blocking accept. Dropping the receiver invalidates all pending updates.
        let _ = TcpStream::connect_timeout(
            &(Ipv4Addr::LOCALHOST, self.port).into(),
            Duration::from_millis(20),
        );
    }
}

fn status(body: &[u8]) -> Option<Value> {
    let value: Value = serde_json::from_slice(body).ok()?;
    let state = value.get("state")?.as_str()?;
    let mut out = json!({"state":state});
    for (name, limit) in [("tool", 64), ("note", 280)] {
        if let Some(field) = value.get(name) {
            let text = field.as_str()?.trim();
            if text.chars().count() > limit {
                return None;
            }
            out[name] = json!(text);
        }
    }
    match state {
        "thinking" | "coding" | "working" | "waiting" | "done" | "error" | "idle" => Some(out),
        "say" if out["note"].as_str().is_some_and(|s| !s.is_empty()) => Some(out),
        "desk"
            if matches!(
                out["note"].as_str(),
                Some("cream" | "sage" | "dark" | "pink" | "mint")
            ) =>
        {
            Some(out)
        }
        _ => None,
    }
}

// This ephemeral credential can only carry the three lifecycle fields.
// In particular, it cannot display text, select a desk or submit input.
fn relay_status(body: &[u8]) -> Option<Value> {
    let v: Value = serde_json::from_slice(body).ok()?;
    let id = v.get("source")?.as_str()?;
    let session = v.get("session")?.as_str()?;
    if v.as_object()?.len() != 3
        || !(1..=16).contains(&id.len())
        || !id.bytes().all(|b| b.is_ascii_lowercase())
        || session.len() != 24
        || !session
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
        return None;
    }
    status(body)?;
    Some(v)
}

fn parse_headers(
    bytes: &[u8],
    port: u16,
    token: &str,
    relay: &str,
) -> Result<(usize, bool), &'static str> {
    let bad = "400 Bad Request";
    let mut lines = std::str::from_utf8(bytes).map_err(|_| bad)?.split("\r\n");
    if lines.next() != Some("POST /agent/status HTTP/1.1") {
        return Err("404 Not Found");
    }
    let (mut auth, mut host, mut length, mut mime) = (None, None, None, None);
    for line in lines {
        let (name, value) = line.split_once(':').ok_or(bad)?;
        let field = match name.to_ascii_lowercase().as_str() {
            "origin" | "transfer-encoding" => return Err("403 Forbidden"),
            "host" => &mut host,
            "authorization" => &mut auth,
            "content-length" => &mut length,
            "content-type" => &mut mime,
            _ => continue,
        };
        if field.replace(value.trim()).is_some() {
            return Err(bad);
        }
    }
    let managed = auth == Some(format!("Bearer {relay}").as_str());
    if host != Some(format!("127.0.0.1:{port}").as_str())
        || (!managed && auth != Some(format!("Bearer {token}").as_str()))
    {
        return Err("401 Unauthorized");
    }
    if !mime.is_some_and(|s| {
        s.split(';')
            .next()
            .unwrap_or("")
            .trim()
            .eq_ignore_ascii_case("application/json")
    }) {
        return Err("415 Unsupported Media Type");
    }
    length
        .and_then(|n| n.parse().ok())
        .filter(|n| (1..=4096).contains(n))
        .map(|n| (n, managed))
        .ok_or(bad)
}

fn receive(
    stream: &mut TcpStream,
    port: u16,
    token: &str,
    relay: &str,
) -> Result<Value, &'static str> {
    let mut bytes = Vec::new();
    let mut body = None;
    let until = Instant::now() + Duration::from_secs(2);
    let bad = "400 Bad Request";
    loop {
        let mut buf = [0; 1024];
        if Instant::now() >= until {
            return Err(bad);
        }
        let n = stream.read(&mut buf).map_err(|_| bad)?;
        if n == 0 {
            return Err(bad);
        }
        bytes.extend_from_slice(&buf[..n]);
        if body.is_none() {
            if let Some(i) = bytes.windows(4).position(|w| w == b"\r\n\r\n") {
                let (size, managed) = parse_headers(&bytes[..i], port, token, relay)?;
                body = Some((i + 4..i + 4 + size, managed));
            } else if bytes.len() >= 8192 {
                return Err(bad);
            }
        }
        if let Some((range, managed)) = &body {
            if let Some(data) = bytes.get(range.clone()) {
                return if *managed {
                    relay_status(data)
                } else {
                    status(data)
                }
                .ok_or(bad);
            }
        }
    }
}

fn serve(
    stream: &mut TcpStream,
    port: u16,
    token: &str,
    relay: &str,
    tx: &SyncSender<Value>,
) -> io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_millis(500)))?;
    stream.set_write_timeout(Some(Duration::from_millis(500)))?;
    let result = receive(stream, port, token, relay)
        .and_then(|value| tx.try_send(value).map_err(|_| "503 Service Unavailable"));
    let (code, body) = match result {
        Ok(()) => ("200 OK", r#"{"ok":true}"#),
        Err(reason) => (reason, r#"{"ok":false}"#),
    };
    write!(stream, "HTTP/1.1 {code}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len())?;
    stream.shutdown(Shutdown::Write)?;
    if result.is_err() {
        // A rejected header may arrive before its body. Avoid resetting a peer still sending it.
        stream.set_read_timeout(Some(Duration::from_millis(25)))?;
        let _ = stream.read(&mut [0; 4096]);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(server: &Server, headers: &str, body: &str) -> String {
        let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, server.port)).unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(3)))
            .unwrap();
        write!(stream,"POST /agent/status HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n{headers}\r\n{body}",server.port,body.len()).unwrap();
        let mut reply = String::new();
        stream.read_to_string(&mut reply).unwrap();
        reply
    }

    #[test]
    fn managed_tools_only_report_anonymous_lifecycle_events() {
        let server = Server::start(0, None).unwrap();
        let auth = format!("Authorization: Bearer {}\r\n", server.relay_token);
        let valid = json!({"state":"thinking","source":"codex","session":"a".repeat(24)});
        for denied in [
            json!({"state":"say","note":"private"}),
            json!({"state":"desk","note":"sage"}),
            json!({"state":"done","source":"codex","session":"project path"}),
            json!({"state":"done","source":"codex","session":"b".repeat(24),"note":"extra"}),
        ] {
            assert!(request(&server, &auth, &denied.to_string()).contains("400"));
        }
        assert!(request(&server, &auth, &valid.to_string()).contains("200"));
        assert_eq!(server.events.try_recv().unwrap(), valid);
    }

    #[test]
    fn loopback_requires_token_and_valid_status() {
        let server = Server::start(0, None).unwrap();
        let body = r#"{"state":"coding","tool":"Codex","extra":1}"#;
        let auth = format!("Authorization: Bearer {}\r\n", server.token);
        assert!(request(&server, "", body).contains("401"));
        assert!(request(&server, "Authorization: Bearer wrong\r\n", body).contains("401"));
        assert!(request(
            &server,
            &format!("{auth}Origin: https://example.com\r\n"),
            body
        )
        .contains("403"));
        assert!(request(&server, &auth, r#"{"state":"desk","note":"file:///"}"#).contains("400"));
        assert!(request(&server, &auth, r#"{"state":"key"}"#).contains("400"));
        assert!(server.events.try_recv().is_err());
        assert!(request(&server, &auth, body).contains("200"));
        assert_eq!(
            server.events.try_recv().unwrap(),
            json!({"state":"coding","tool":"Codex"})
        );
        assert!(request(&server, &auth, r#"{"state":"working"}"#).contains("200"));
        assert_eq!(
            server.events.try_recv().unwrap(),
            json!({"state":"working"})
        );
        assert_eq!(
            status(br#"{"state":"desk","note":"sage"}"#).unwrap()["note"],
            "sage"
        );
    }
}
