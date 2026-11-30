use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, State};

use crate::capture::{self, DisplayInfo};
use crate::input::ControlEvent;
use crate::permissions::{self, PermissionsReport};
use crate::session::{self, lock, RemoteState, SessionStatus};

const NO_SESSION: &str = "No hay una sesión remota aprobada";

#[tauri::command]
pub fn remote_get_displays() -> Result<Vec<DisplayInfo>, String> {
    capture::list_displays()
}

/// Must only be invoked after the host user clicked "Aceptar".
#[tauri::command]
pub fn remote_begin_session(
    app: AppHandle,
    state: State<'_, RemoteState>,
    session_id: String,
    allow_control: bool,
    display_id: Option<u32>,
) -> Result<(), String> {
    if session_id.trim().is_empty() {
        return Err("sessionId inválido".into());
    }
    let display = capture::resolve_display(display_id)?;
    let replacing = lock(&state.session)
        .session_id
        .as_ref()
        .is_some_and(|existing| existing != &session_id);
    if replacing {
        // A stale session (e.g. webview reloaded) is torn down before arming the new one.
        session::end_session(&app, &state, "requested");
    }
    {
        let mut s = lock(&state.session);
        s.session_id = Some(session_id);
        s.allow_control = allow_control;
        s.display = Some(display);
    }
    session::register_panic_shortcut(&app);
    Ok(())
}

#[tauri::command]
pub fn remote_set_control(state: State<'_, RemoteState>, allow_control: bool) -> Result<(), String> {
    {
        let mut s = lock(&state.session);
        if s.session_id.is_none() {
            return Err(NO_SESSION.into());
        }
        s.allow_control = allow_control;
    }
    if !allow_control {
        lock(&state.input).release_all();
    }
    Ok(())
}

#[tauri::command]
pub fn remote_end_session(app: AppHandle, state: State<'_, RemoteState>) {
    session::end_session(&app, &state, "requested");
}

#[tauri::command]
pub fn remote_session_status(state: State<'_, RemoteState>) -> SessionStatus {
    let s = lock(&state.session);
    SessionStatus {
        active: s.session_id.is_some(),
        session_id: s.session_id.clone(),
        allow_control: s.allow_control,
        display_id: s.display.map(|d| d.id),
        capturing: lock(&state.capture).is_some(),
    }
}

#[tauri::command]
pub fn remote_start_capture(
    state: State<'_, RemoteState>,
    display_id: Option<u32>,
    fps: u32,
    max_width: u32,
    on_frame: Channel<InvokeResponseBody>,
) -> Result<(), String> {
    let target = {
        let mut s = lock(&state.session);
        if s.session_id.is_none() {
            return Err(NO_SESSION.into());
        }
        // Keep input mapping in sync with what is being streamed.
        let geom = match display_id {
            Some(id) if s.display.map(|d| d.id) != Some(id) => capture::resolve_display(Some(id))?,
            _ => match s.display {
                Some(d) => d,
                None => capture::resolve_display(None)?,
            },
        };
        s.display = Some(geom);
        geom.id
    };
    if let Some(prev) = lock(&state.capture).take() {
        prev.stop();
    }
    let handle = capture::start(target, fps, max_width.clamp(320, 3840), on_frame)?;
    *lock(&state.capture) = Some(handle);
    Ok(())
}

#[tauri::command]
pub fn remote_stop_capture(state: State<'_, RemoteState>) {
    if let Some(handle) = lock(&state.capture).take() {
        handle.stop();
    }
}

/// Sync on purpose: Tauri runs sync commands on the main thread, which macOS
/// requires for keyboard-layout lookups performed by enigo.
#[tauri::command]
pub fn remote_input(state: State<'_, RemoteState>, event: ControlEvent) -> Result<(), String> {
    if matches!(event, ControlEvent::Ping { .. }) {
        return Ok(());
    }
    let display = {
        let s = lock(&state.session);
        if s.session_id.is_none() {
            return Err(NO_SESSION.into());
        }
        if !s.allow_control {
            return Err("El control remoto no está permitido".into());
        }
        s.display.ok_or_else(|| NO_SESSION.to_string())?
    };
    lock(&state.input).handle(&display, event)
}

#[tauri::command]
pub fn remote_check_permissions() -> PermissionsReport {
    permissions::check()
}

#[tauri::command]
pub fn remote_request_permissions() -> PermissionsReport {
    permissions::request()
}
