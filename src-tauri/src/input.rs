//! Translates protocol `ControlEvent`s into native input via enigo.

use std::collections::HashSet;

use enigo::{Axis, Button, Coordinate, Direction, Enigo, Key, Keyboard, Mouse, Settings};
use serde::Deserialize;

use crate::session::DisplayGeom;

/// Max characters accepted in a single `text` event.
const MAX_TEXT_LEN: usize = 4096;
/// Approximate pixels per wheel "line" (browsers report ~100px per notch, trackpads less).
const PX_PER_LINE: f64 = 40.0;

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum MouseBtn {
    Left,
    Right,
    Middle,
}

impl From<MouseBtn> for Button {
    fn from(b: MouseBtn) -> Self {
        match b {
            MouseBtn::Left => Button::Left,
            MouseBtn::Right => Button::Right,
            MouseBtn::Middle => Button::Middle,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "t")]
pub enum ControlEvent {
    #[serde(rename = "mm")]
    MouseMove { x: f64, y: f64 },
    #[serde(rename = "md")]
    MouseDown { b: MouseBtn, x: f64, y: f64 },
    #[serde(rename = "mu")]
    MouseUp { b: MouseBtn, x: f64, y: f64 },
    #[serde(rename = "wh")]
    Wheel { dx: f64, dy: f64 },
    #[serde(rename = "kd")]
    KeyDown {
        code: String,
        #[serde(default)]
        #[allow(dead_code)]
        key: String,
    },
    #[serde(rename = "ku")]
    KeyUp {
        code: String,
        #[serde(default)]
        #[allow(dead_code)]
        key: String,
    },
    #[serde(rename = "text")]
    Text { s: String },
    #[serde(rename = "ping")]
    Ping {
        #[allow(dead_code)]
        ts: f64,
    },
}

#[derive(Default)]
pub struct InputDriver {
    enigo: Option<Enigo>,
    held_keys: HashSet<String>,
    held_buttons: HashSet<MouseBtn>,
    wheel_acc: (f64, f64),
}

fn map_point(d: &DisplayGeom, x: f64, y: f64) -> (i32, i32) {
    let nx = if x.is_finite() { x.clamp(0.0, 1.0) } else { 0.5 };
    let ny = if y.is_finite() { y.clamp(0.0, 1.0) } else { 0.5 };
    // xcap reports geometry in the same space enigo injects into
    // (points on macOS — scale factor already applied —, physical px on Windows/X11).
    let px = d.x + (nx * (d.width.saturating_sub(1)) as f64).round() as i32;
    let py = d.y + (ny * (d.height.saturating_sub(1)) as f64).round() as i32;
    (px, py)
}

fn is_ctrl(c: &str) -> bool {
    c == "ControlLeft" || c == "ControlRight"
}
fn is_alt(c: &str) -> bool {
    c == "AltLeft" || c == "AltRight"
}
fn is_shift(c: &str) -> bool {
    c == "ShiftLeft" || c == "ShiftRight"
}
fn is_meta(c: &str) -> bool {
    c == "MetaLeft" || c == "MetaRight" || c == "OSLeft" || c == "OSRight"
}

impl InputDriver {
    fn enigo(&mut self) -> Result<&mut Enigo, String> {
        if self.enigo.is_none() {
            let e = Enigo::new(&Settings::default())
                .map_err(|e| format!("No se pudo inicializar el control de entrada: {e}"))?;
            self.enigo = Some(e);
        }
        Ok(self.enigo.as_mut().expect("initialized"))
    }

    fn mods(&self) -> (bool, bool, bool, bool) {
        let k = &self.held_keys;
        (
            k.iter().any(|c| is_ctrl(c)),
            k.iter().any(|c| is_alt(c)),
            k.iter().any(|c| is_shift(c)),
            k.iter().any(|c| is_meta(c)),
        )
    }

    /// Returns true if pressing `code` with the currently held modifiers forms a
    /// blocked system combination.
    fn is_dangerous(&self, code: &str) -> bool {
        let (ctrl, alt, shift, meta) = self.mods();
        match code {
            // Ctrl+Alt+Supr / Ctrl+Alt+Backspace (X11 kill)
            "Delete" | "Backspace" if ctrl && alt => true,
            // Win+L (bloquear), Ctrl+Cmd+Q (bloquear macOS), Cmd+Shift+Q (cerrar sesión macOS)
            "KeyL" if meta && !ctrl && !alt => true,
            "KeyQ" if meta && (ctrl || shift) => true,
            // Cmd+Option+Esc (forzar salida macOS), Ctrl+Shift+Esc (administrador de tareas)
            "Escape" if (meta && alt) || (ctrl && shift) => true,
            // Atajo de pánico del propio host: nunca se inyecta.
            "F12" if shift && (ctrl || meta) => true,
            // Teclas de energía / expulsión
            "Power" | "Eject" | "Sleep" | "WakeUp" => true,
            _ => false,
        }
    }

    pub fn handle(&mut self, display: &DisplayGeom, ev: ControlEvent) -> Result<(), String> {
        match ev {
            ControlEvent::Ping { .. } => Ok(()),
            ControlEvent::MouseMove { x, y } => {
                let (px, py) = map_point(display, x, y);
                self.enigo()?
                    .move_mouse(px, py, Coordinate::Abs)
                    .map_err(|e| e.to_string())
            }
            ControlEvent::MouseDown { b, x, y } => {
                let (px, py) = map_point(display, x, y);
                let en = self.enigo()?;
                en.move_mouse(px, py, Coordinate::Abs).map_err(|e| e.to_string())?;
                en.button(b.into(), Direction::Press).map_err(|e| e.to_string())?;
                self.held_buttons.insert(b);
                Ok(())
            }
            ControlEvent::MouseUp { b, x, y } => {
                let (px, py) = map_point(display, x, y);
                let en = self.enigo()?;
                en.move_mouse(px, py, Coordinate::Abs).map_err(|e| e.to_string())?;
                en.button(b.into(), Direction::Release).map_err(|e| e.to_string())?;
                self.held_buttons.remove(&b);
                Ok(())
            }
            ControlEvent::Wheel { dx, dy } => {
                if !dx.is_finite() || !dy.is_finite() {
                    return Ok(());
                }
                self.wheel_acc.0 += dx.clamp(-2000.0, 2000.0) / PX_PER_LINE;
                self.wheel_acc.1 += dy.clamp(-2000.0, 2000.0) / PX_PER_LINE;
                let lx = self.wheel_acc.0.trunc() as i32;
                let ly = self.wheel_acc.1.trunc() as i32;
                self.wheel_acc.0 -= lx as f64;
                self.wheel_acc.1 -= ly as f64;
                let en = self.enigo()?;
                if ly != 0 {
                    en.scroll(ly, Axis::Vertical).map_err(|e| e.to_string())?;
                }
                if lx != 0 {
                    en.scroll(lx, Axis::Horizontal).map_err(|e| e.to_string())?;
                }
                Ok(())
            }
            ControlEvent::KeyDown { code, .. } => {
                let key = code_to_key(&code).ok_or_else(|| format!("Tecla no soportada: {code}"))?;
                if self.is_dangerous(&code) {
                    return Err("Combinación de teclas bloqueada por seguridad".into());
                }
                self.enigo()?.key(key, Direction::Press).map_err(|e| e.to_string())?;
                self.held_keys.insert(code);
                Ok(())
            }
            ControlEvent::KeyUp { code, .. } => {
                let Some(key) = code_to_key(&code) else {
                    return Ok(());
                };
                // Only release keys we actually pressed (blocked keys were never pressed).
                if self.held_keys.remove(&code) {
                    self.enigo()?.key(key, Direction::Release).map_err(|e| e.to_string())?;
                }
                Ok(())
            }
            ControlEvent::Text { s } => {
                let text: String = s
                    .chars()
                    .filter(|c| !c.is_control() || *c == '\n' || *c == '\t')
                    .take(MAX_TEXT_LEN)
                    .collect();
                if text.is_empty() {
                    return Ok(());
                }
                self.enigo()?.text(&text).map_err(|e| e.to_string())
            }
        }
    }

    /// Releases every key/button pressed through the session (prevents stuck keys).
    pub fn release_all(&mut self) {
        let keys: Vec<String> = self.held_keys.drain().collect();
        let buttons: Vec<MouseBtn> = self.held_buttons.drain().collect();
        self.wheel_acc = (0.0, 0.0);
        let Some(en) = self.enigo.as_mut() else {
            return;
        };
        for code in keys {
            if let Some(k) = code_to_key(&code) {
                let _ = en.key(k, Direction::Release);
            }
        }
        for b in buttons {
            let _ = en.button(b.into(), Direction::Release);
        }
    }
}

/// Maps `KeyboardEvent.code` (physical key, US layout reference) to an enigo key.
pub fn code_to_key(code: &str) -> Option<Key> {
    if let Some(l) = code.strip_prefix("Key") {
        let c = l.chars().next()?;
        if l.len() == 1 && c.is_ascii_alphabetic() {
            return Some(Key::Unicode(c.to_ascii_lowercase()));
        }
    }
    if let Some(d) = code.strip_prefix("Digit") {
        let c = d.chars().next()?;
        if d.len() == 1 && c.is_ascii_digit() {
            return Some(Key::Unicode(c));
        }
    }
    if let Some(d) = code.strip_prefix("Numpad") {
        if d.len() == 1 {
            return Some(match d.chars().next()? {
                '0' => Key::Numpad0,
                '1' => Key::Numpad1,
                '2' => Key::Numpad2,
                '3' => Key::Numpad3,
                '4' => Key::Numpad4,
                '5' => Key::Numpad5,
                '6' => Key::Numpad6,
                '7' => Key::Numpad7,
                '8' => Key::Numpad8,
                '9' => Key::Numpad9,
                _ => return None,
            });
        }
    }
    Some(match code {
        "F1" => Key::F1,
        "F2" => Key::F2,
        "F3" => Key::F3,
        "F4" => Key::F4,
        "F5" => Key::F5,
        "F6" => Key::F6,
        "F7" => Key::F7,
        "F8" => Key::F8,
        "F9" => Key::F9,
        "F10" => Key::F10,
        "F11" => Key::F11,
        "F12" => Key::F12,
        "ArrowUp" => Key::UpArrow,
        "ArrowDown" => Key::DownArrow,
        "ArrowLeft" => Key::LeftArrow,
        "ArrowRight" => Key::RightArrow,
        "ShiftLeft" => Key::LShift,
        "ShiftRight" => Key::RShift,
        "ControlLeft" => Key::LControl,
        "ControlRight" => Key::RControl,
        "AltLeft" => Key::Alt,
        #[cfg(target_os = "macos")]
        "AltRight" => Key::ROption,
        #[cfg(target_os = "windows")]
        "AltRight" => Key::RMenu,
        #[cfg(all(unix, not(target_os = "macos")))]
        "AltRight" => Key::Alt,
        "MetaLeft" | "OSLeft" => Key::Meta,
        #[cfg(target_os = "macos")]
        "MetaRight" | "OSRight" => Key::RCommand,
        #[cfg(target_os = "windows")]
        "MetaRight" | "OSRight" => Key::RWin,
        #[cfg(all(unix, not(target_os = "macos")))]
        "MetaRight" | "OSRight" => Key::Meta,
        "Enter" | "NumpadEnter" => Key::Return,
        "Escape" => Key::Escape,
        "Tab" => Key::Tab,
        "Backspace" => Key::Backspace,
        "Delete" => Key::Delete,
        "Home" => Key::Home,
        "End" => Key::End,
        "PageUp" => Key::PageUp,
        "PageDown" => Key::PageDown,
        "Space" => Key::Space,
        "CapsLock" => Key::CapsLock,
        #[cfg(not(target_os = "macos"))]
        "Insert" => Key::Insert,
        "NumpadAdd" => Key::Add,
        "NumpadSubtract" => Key::Subtract,
        "NumpadMultiply" => Key::Multiply,
        "NumpadDivide" => Key::Divide,
        "NumpadDecimal" => Key::Decimal,
        // Punctuation: US-layout reference characters for the physical key.
        "Minus" => Key::Unicode('-'),
        "Equal" => Key::Unicode('='),
        "BracketLeft" => Key::Unicode('['),
        "BracketRight" => Key::Unicode(']'),
        "Backslash" | "IntlBackslash" => Key::Unicode('\\'),
        "Semicolon" => Key::Unicode(';'),
        "Quote" => Key::Unicode('\''),
        "Backquote" => Key::Unicode('`'),
        "Comma" => Key::Unicode(','),
        "Period" => Key::Unicode('.'),
        "Slash" => Key::Unicode('/'),
        _ => return None,
    })
}
