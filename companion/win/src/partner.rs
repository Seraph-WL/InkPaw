use serde_json::{json, Value};
use tauri::Url;

pub fn reply(input: &Value) -> Result<String, String> {
    let invalid = || "invalid".to_owned();
    let address = input["endpoint"]
        .as_str()
        .filter(|s| s.len() <= 2048)
        .ok_or_else(invalid)?;
    let url = Url::parse(address).map_err(|_| invalid())?;
    let host = url.host_str().ok_or_else(invalid)?;
    let local = matches!(host, "localhost" | "127.0.0.1" | "[::1]");
    if !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || !(url.scheme() == "https" || url.scheme() == "http" && local)
    {
        return Err(invalid());
    }
    let model = input["model"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 256)
        .ok_or_else(invalid)?;
    let key = input["key"]
        .as_str()
        .filter(|s| s.len() <= 4096 && s.bytes().all(|b| (33..=126).contains(&b)))
        .ok_or_else(invalid)?;
    let rows = input["messages"]
        .as_array()
        .filter(|a| (1..=15).contains(&a.len()) && a.len() % 2 == 1)
        .ok_or_else(invalid)?;
    let mut messages = Vec::new();
    let mut total = 0;
    for (index, row) in rows.iter().enumerate() {
        let role = if index % 2 == 0 { "user" } else { "assistant" };
        let content = row["content"]
            .as_str()
            .filter(|s| !s.is_empty() && s.len() <= 32768)
            .ok_or_else(invalid)?;
        if row["role"] != role {
            return Err(invalid());
        }
        total += content.len();
        messages.push(json!({"role":role, "content":content}));
    }
    if total > 120_000 {
        return Err(invalid());
    }
    let payload = json!({"model":model, "messages":messages, "stream":false}).to_string();
    let bytes = post(&url, key, payload.as_bytes())?;
    let result: Value = serde_json::from_slice(&bytes).map_err(|_| "response")?;
    result["choices"][0]["message"]["content"]
        .as_str()
        .filter(|s| !s.is_empty() && s.len() <= 32768)
        .map(str::to_owned)
        .ok_or_else(|| "response".into())
}

#[cfg(windows)]
fn post(url: &Url, key: &str, body: &[u8]) -> Result<Vec<u8>, String> {
    request(url, Some((key, body)))
}

#[cfg(windows)]
pub fn lyrics(title: &str, artist: &str) -> Option<String> {
    let mut url = Url::parse("https://lrclib.net/api/get").ok()?;
    url.query_pairs_mut()
        .append_pair("track_name", title)
        .append_pair("artist_name", artist);
    let result: Value = serde_json::from_slice(&request(&url, None).ok()?).ok()?;
    if result["instrumental"] == true {
        return None;
    }
    result["syncedLyrics"].as_str().map(str::to_owned)
}

#[cfg(windows)]
fn request(url: &Url, post: Option<(&str, &[u8])>) -> Result<Vec<u8>, String> {
    let (key, body) = post.unwrap_or_default();
    let start = std::time::Instant::now();
    use std::{ffi::c_void, ptr};
    use windows::core::{w, HSTRING, PCWSTR};
    use windows::Win32::Networking::WinHttp::*;
    struct Handle(*mut c_void);
    impl Handle {
        fn new(handle: *mut c_void) -> Result<Self, String> {
            if handle.is_null() {
                Err("network".into())
            } else {
                Ok(Self(handle))
            }
        }
    }
    impl Drop for Handle {
        fn drop(&mut self) {
            unsafe {
                let _ = WinHttpCloseHandle(self.0);
            }
        }
    }
    let network = |_| "network".to_owned();
    let secure = url.scheme() == "https";
    let target = url.path().to_owned() + &url.query().map_or_else(String::new, |q| format!("?{q}"));
    let mut headers = String::from("Content-Type: application/json\r\n");
    if !key.is_empty() {
        headers += &format!("Authorization: Bearer {key}\r\n");
    }
    let headers: Vec<u16> = headers.encode_utf16().collect();
    unsafe {
        let proxy = if secure {
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY
        } else {
            WINHTTP_ACCESS_TYPE_NO_PROXY
        };
        let session = Handle::new(WinHttpOpen(
            w!("InkPaw"),
            proxy,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        ))?;
        if post.is_some() {
            WinHttpSetTimeouts(session.0, 8_000, 12_000, 20_000, 45_000)
        } else {
            WinHttpSetTimeouts(session.0, 500, 700, 500, 1300)
        }
        .map_err(network)?;
        let connection = Handle::new(WinHttpConnect(
            session.0,
            &HSTRING::from(url.host_str().unwrap()),
            url.port_or_known_default().unwrap(),
            0,
        ))?;
        let flags = if secure {
            WINHTTP_FLAG_SECURE
        } else {
            WINHTTP_OPEN_REQUEST_FLAGS(0)
        };
        let request = Handle::new(WinHttpOpenRequest(
            connection.0,
            if post.is_some() {
                w!("POST")
            } else {
                w!("GET")
            },
            &HSTRING::from(target),
            PCWSTR::null(),
            PCWSTR::null(),
            ptr::null(),
            flags,
        ))?;
        WinHttpSetOption(
            Some(request.0),
            WINHTTP_OPTION_REDIRECT_POLICY,
            Some(&WINHTTP_OPTION_REDIRECT_POLICY_NEVER.to_ne_bytes()),
        )
        .map_err(network)?;
        WinHttpSetOption(
            Some(request.0),
            WINHTTP_OPTION_DISABLE_FEATURE,
            Some(&(WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION).to_ne_bytes()),
        )
        .map_err(network)?;
        WinHttpSendRequest(
            request.0,
            post.map(|_| headers.as_slice()),
            post.map(|_| body.as_ptr().cast()),
            body.len() as u32,
            body.len() as u32,
            0,
        )
        .map_err(network)?;
        WinHttpReceiveResponse(request.0, ptr::null_mut()).map_err(network)?;
        let (mut status, mut size) = (0u32, 4u32);
        WinHttpQueryHeaders(
            request.0,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some((&raw mut status).cast()),
            &mut size,
            ptr::null_mut(),
        )
        .map_err(network)?;
        if !(200..300).contains(&status) {
            return Err(format!("HTTP {status}"));
        }
        let mut bytes = Vec::new();
        let mut chunk = [0u8; 8192];
        loop {
            if start.elapsed() > std::time::Duration::from_secs(if post.is_some() { 55 } else { 3 })
            {
                return Err("network".into());
            }
            let mut read = 0;
            WinHttpReadData(
                request.0,
                chunk.as_mut_ptr().cast(),
                chunk.len() as u32,
                &mut read,
            )
            .map_err(network)?;
            if read == 0 {
                return Ok(bytes);
            }
            if bytes.len() + read as usize > 1_048_576 {
                return Err("oversize".into());
            }
            bytes.extend_from_slice(&chunk[..read as usize]);
        }
    }
}

#[cfg(not(windows))]
fn post(_: &Url, _: &str, _: &[u8]) -> Result<Vec<u8>, String> {
    Err("network".into())
}
