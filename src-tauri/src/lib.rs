//! AppDesk native agent: real screen capture (xcap), input injection (enigo)
//! and consent-gated remote session state. See docs/REMOTE_PROTOCOL.md.

mod capture;
mod commands;
mod input;
mod oauth;
mod permissions;
mod session;

use session::RemoteState;
use tauri::Manager;
use tauri_plugin_global_shortcut::ShortcutState;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed && *shortcut == session::panic_shortcut()
                    {
                        let state = app.state::<RemoteState>();
                        session::end_session(app, &state, "panic_shortcut");
                    }
                })
                .build(),
        )
        .manage(RemoteState::default())
        .invoke_handler(tauri::generate_handler![
            commands::remote_get_displays,
            commands::remote_begin_session,
            commands::remote_set_control,
            commands::remote_end_session,
            commands::remote_start_capture,
            commands::remote_stop_capture,
            commands::remote_input,
            commands::remote_session_status,
            commands::remote_check_permissions,
            commands::remote_request_permissions,
            oauth::oauth_start_loopback,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
