//! Desktop OAuth via the system browser + loopback redirect (RFC 8252).
//!
//! Embedded webviews can't use passkeys and Google discourages signing in
//! inside them, so the app opens Google in the user's default browser. The
//! backend redirects the final result to `http://127.0.0.1:<port>/callback`,
//! served here by a one-shot listener. Result is emitted as `oauth://callback`.

use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

const TIMEOUT: Duration = Duration::from_secs(300);
/// Bumped on every start so a previous, still-waiting listener gives up.
static GENERATION: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Serialize)]
pub struct OAuthResult {
    token: Option<String>,
    error: Option<String>,
}

const PAGE_OK: &str = "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><title>AppDesk</title>\
<body style=\"font-family:system-ui;background:#0b0b0d;color:#ededE8;display:grid;place-items:center;height:100vh;margin:0\">\
<div style=\"text-align:center\"><h1 style=\"font-weight:600\">Listo, ya puedes volver a AppDesk</h1>\
<p style=\"color:#a6a6a0\">Puedes cerrar esta pestaña.</p></div></body></html>";

const PAGE_ERR: &str = "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><title>AppDesk</title>\
<body style=\"font-family:system-ui;background:#0b0b0d;color:#ededE8;display:grid;place-items:center;height:100vh;margin:0\">\
<div style=\"text-align:center\"><h1 style=\"font-weight:600\">No se pudo iniciar sesión</h1>\
<p style=\"color:#a6a6a0\">Vuelve a AppDesk e inténtalo de nuevo.</p></div></body></html>";

/// Starts the listener and returns the port to pass to the backend.
#[tauri::command]
pub fn oauth_start_loopback(app: AppHandle) -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;

    std::thread::spawn(move || {
        let deadline = Instant::now() + TIMEOUT;
        while Instant::now() < deadline && GENERATION.load(Ordering::SeqCst) == generation {
            match listener.accept() {
                Ok((stream, _)) => {
                    if let Some(result) = handle(stream) {
                        let _ = app.emit("oauth://callback", result);
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                        return;
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(100));
                }
                Err(_) => break,
            }
        }
        if GENERATION.load(Ordering::SeqCst) == generation {
            let _ = app.emit(
                "oauth://callback",
                OAuthResult { token: None, error: Some("timeout".into()) },
            );
        }
    });

    Ok(port)
}

/// Returns `Some` once the `/callback` request arrived; `None` for anything else
/// (favicon, probes), which keeps the listener waiting.
fn handle(mut stream: TcpStream) -> Option<OAuthResult> {
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = [0u8; 8192];
    let n = stream.read(&mut buf).ok()?;
    let request = String::from_utf8_lossy(&buf[..n]);
    let target = request.lines().next()?.split_whitespace().nth(1)?.to_string();

    let Some(query) = target.strip_prefix("/callback?") else {
        respond(&mut stream, "404 Not Found", "");
        return None;
    };

    let param = |name: &str| {
        query.split('&').find_map(|kv| {
            let (k, v) = kv.split_once('=')?;
            (k == name).then(|| percent_decode(v))
        })
    };
    let result = OAuthResult { token: param("token"), error: param("error") };
    let ok = result.token.is_some() && result.error.is_none();
    respond(&mut stream, "200 OK", if ok { PAGE_OK } else { PAGE_ERR });
    Some(result)
}

fn respond(stream: &mut TcpStream, status: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\n\
Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                match u8::from_str_radix(&s[i + 1..i + 3], 16) {
                    Ok(b) => {
                        out.push(b);
                        i += 3;
                        continue;
                    }
                    Err(_) => out.push(b'%'),
                }
            }
            b'+' => out.push(b' '),
            b => out.push(b),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_query_values() {
        assert_eq!(percent_decode("a.b-c_d"), "a.b-c_d");
        assert_eq!(percent_decode("x%3Ay%2Fz"), "x:y/z");
        assert_eq!(percent_decode("bad%zz"), "bad%zz");
        assert_eq!(percent_decode("end%4"), "end%4");
    }
}
