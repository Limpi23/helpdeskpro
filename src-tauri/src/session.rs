use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut};

use crate::capture::CaptureHandle;
use crate::input::InputDriver;

/// Geometry of the display being shared, in the coordinate space that the
/// input backend expects (points on macOS, physical pixels on Windows/X11).
#[derive(Debug, Clone, Copy)]
pub struct DisplayGeom {
    pub id: u32,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

#[derive(Default)]
pub struct SessionInner {
    pub session_id: Option<String>,
    pub allow_control: bool,
    pub display: Option<DisplayGeom>,
}

#[derive(Default)]
pub struct RemoteState {
    pub session: Mutex<SessionInner>,
    pub capture: Mutex<Option<CaptureHandle>>,
    pub input: Mutex<InputDriver>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EndedPayload {
    pub session_id: Option<String>,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStatus {
    pub active: bool,
    pub session_id: Option<String>,
    pub allow_control: bool,
    pub display_id: Option<u32>,
    pub capturing: bool,
}

pub fn panic_shortcut() -> Shortcut {
    #[cfg(target_os = "macos")]
    let mods = Modifiers::SUPER | Modifiers::SHIFT;
    #[cfg(not(target_os = "macos"))]
    let mods = Modifiers::CONTROL | Modifiers::SHIFT;
    Shortcut::new(Some(mods), Code::F12)
}

pub fn register_panic_shortcut<R: Runtime>(app: &AppHandle<R>) {
    let gs = app.global_shortcut();
    let sc = panic_shortcut();
    if !gs.is_registered(sc) {
        if let Err(e) = gs.register(sc) {
            log::warn!("no se pudo registrar el atajo de pánico: {e}");
        }
    }
}

fn unregister_panic_shortcut<R: Runtime>(app: &AppHandle<R>) {
    let gs = app.global_shortcut();
    let sc = panic_shortcut();
    if gs.is_registered(sc) {
        let _ = gs.unregister(sc);
    }
}

pub fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|p| p.into_inner())
}

/// Stops capture, releases any held keys/buttons and clears the session.
/// Idempotent. When triggered natively (panic shortcut) the webview is
/// notified through the `remote://ended` event so it can signal the peer.
pub fn end_session<R: Runtime>(app: &AppHandle<R>, state: &RemoteState, reason: &str) {
    if let Some(handle) = lock(&state.capture).take() {
        handle.stop();
    }
    lock(&state.input).release_all();
    let previous = {
        let mut s = lock(&state.session);
        let id = s.session_id.take();
        s.allow_control = false;
        s.display = None;
        id
    };
    unregister_panic_shortcut(app);
    if reason != "requested" {
        let _ = app.emit(
            "remote://ended",
            EndedPayload {
                session_id: previous,
                reason: reason.to_string(),
            },
        );
    }
}
