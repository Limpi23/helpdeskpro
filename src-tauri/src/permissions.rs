//! OS permission checks required for remote assistance.
//! macOS needs "Grabación de pantalla" (capture) and "Accesibilidad" (input).

use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PermState {
    Granted,
    Denied,
    #[cfg_attr(target_os = "macos", allow(dead_code))]
    Unknown,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PermissionsReport {
    pub platform: String,
    pub screen_recording: PermState,
    pub accessibility: PermState,
}

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::c_void;

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGPreflightScreenCaptureAccess() -> bool;
        fn CGRequestScreenCaptureAccess() -> bool;
    }

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        fn AXIsProcessTrusted() -> bool;
        fn AXIsProcessTrustedWithOptions(options: *const c_void) -> bool;
        static kAXTrustedCheckOptionPrompt: *const c_void;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFBooleanTrue: *const c_void;
        static kCFTypeDictionaryKeyCallBacks: u8;
        static kCFTypeDictionaryValueCallBacks: u8;
        fn CFDictionaryCreate(
            allocator: *const c_void,
            keys: *const *const c_void,
            values: *const *const c_void,
            num_values: isize,
            key_callbacks: *const u8,
            value_callbacks: *const u8,
        ) -> *const c_void;
        fn CFRelease(cf: *const c_void);
    }

    pub fn screen_recording() -> bool {
        unsafe { CGPreflightScreenCaptureAccess() }
    }

    pub fn accessibility() -> bool {
        unsafe { AXIsProcessTrusted() }
    }

    pub fn request() {
        unsafe {
            if !CGPreflightScreenCaptureAccess() {
                CGRequestScreenCaptureAccess();
            }
            let keys = [kAXTrustedCheckOptionPrompt];
            let values = [kCFBooleanTrue];
            let dict = CFDictionaryCreate(
                std::ptr::null(),
                keys.as_ptr(),
                values.as_ptr(),
                1,
                &kCFTypeDictionaryKeyCallBacks,
                &kCFTypeDictionaryValueCallBacks,
            );
            if !dict.is_null() {
                AXIsProcessTrustedWithOptions(dict);
                CFRelease(dict);
            }
        }
    }
}

fn bool_state(b: bool) -> PermState {
    if b {
        PermState::Granted
    } else {
        PermState::Denied
    }
}

pub fn check() -> PermissionsReport {
    #[cfg(target_os = "macos")]
    {
        PermissionsReport {
            platform: "macos".into(),
            screen_recording: bool_state(mac::screen_recording()),
            accessibility: bool_state(mac::accessibility()),
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        // Windows/X11 need no explicit grant; probe capture to detect e.g. Wayland issues.
        let capture_ok = xcap::Monitor::all().map(|m| !m.is_empty()).unwrap_or(false);
        PermissionsReport {
            platform: std::env::consts::OS.into(),
            screen_recording: bool_state(capture_ok),
            accessibility: PermState::Unknown,
        }
    }
}

/// Opens the system prompts for missing permissions (macOS). No-op elsewhere.
pub fn request() -> PermissionsReport {
    #[cfg(target_os = "macos")]
    mac::request();
    check()
}
