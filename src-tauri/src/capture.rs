use std::io::Cursor;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ExtendedColorType};
use serde::Serialize;
use tauri::ipc::{Channel, InvokeResponseBody};
use xcap::Monitor;

use crate::session::DisplayGeom;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub id: u32,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub scale_factor: f32,
    pub is_primary: bool,
}

fn monitor_info(m: &Monitor) -> Result<DisplayInfo, String> {
    let e = |err: xcap::XCapError| err.to_string();
    Ok(DisplayInfo {
        id: m.id().map_err(e)?,
        name: m
            .friendly_name()
            .or_else(|_| m.name())
            .unwrap_or_else(|_| "Pantalla".into()),
        width: m.width().map_err(e)?,
        height: m.height().map_err(e)?,
        x: m.x().map_err(e)?,
        y: m.y().map_err(e)?,
        scale_factor: m.scale_factor().unwrap_or(1.0),
        is_primary: m.is_primary().unwrap_or(false),
    })
}

pub fn list_displays() -> Result<Vec<DisplayInfo>, String> {
    let monitors = Monitor::all().map_err(|e| e.to_string())?;
    let mut out: Vec<DisplayInfo> = monitors.iter().filter_map(|m| monitor_info(m).ok()).collect();
    // Primary first so the UI/default selection is stable.
    out.sort_by_key(|d| !d.is_primary);
    Ok(out)
}

/// Resolves the requested display (or the primary one) to its geometry.
pub fn resolve_display(display_id: Option<u32>) -> Result<DisplayGeom, String> {
    let displays = list_displays()?;
    let chosen = match display_id {
        Some(id) => displays.iter().find(|d| d.id == id),
        None => displays.iter().find(|d| d.is_primary).or(displays.first()),
    }
    .ok_or_else(|| "No se encontró la pantalla solicitada".to_string())?;
    Ok(DisplayGeom {
        id: chosen.id,
        x: chosen.x,
        y: chosen.y,
        width: chosen.width,
        height: chosen.height,
    })
}

fn find_monitor(id: u32) -> Result<Monitor, String> {
    Monitor::all()
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|m| m.id().ok() == Some(id))
        .ok_or_else(|| "La pantalla ya no está disponible".to_string())
}

/// Captures one frame and encodes it as JPEG, downscaled to `max_width`.
pub fn capture_jpeg(monitor: &Monitor, max_width: u32, quality: u8) -> Result<Vec<u8>, String> {
    let rgba = monitor.capture_image().map_err(|e| e.to_string())?;
    let (w, h) = rgba.dimensions();
    let img = DynamicImage::ImageRgba8(rgba);
    let img = if max_width > 0 && w > max_width {
        let nh = ((h as u64 * max_width as u64) / w as u64).max(1) as u32;
        img.resize_exact(max_width, nh, FilterType::Triangle)
    } else {
        img
    };
    let rgb = img.to_rgb8();
    let mut buf = Vec::with_capacity((rgb.width() * rgb.height() / 6) as usize);
    JpegEncoder::new_with_quality(Cursor::new(&mut buf), quality)
        .encode(rgb.as_raw(), rgb.width(), rgb.height(), ExtendedColorType::Rgb8)
        .map_err(|e| e.to_string())?;
    Ok(buf)
}

pub struct CaptureHandle {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl CaptureHandle {
    pub fn stop(mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(t) = self.thread.take() {
            // Detach if the thread is stuck in a slow capture; it exits on the next tick.
            if t.is_finished() {
                let _ = t.join();
            }
        }
    }
}

impl Drop for CaptureHandle {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
    }
}

/// Spawns a background thread that streams JPEG frames (raw bytes) to `channel`
/// at most `fps` times per second. The stream stops when the handle is stopped
/// or the channel is closed by the webview.
pub fn start(display_id: u32, fps: u32, max_width: u32, channel: Channel<InvokeResponseBody>) -> Result<CaptureHandle, String> {
    // Fail fast (e.g. macOS without Screen Recording permission) so the UI can explain.
    let first = capture_jpeg(&find_monitor(display_id)?, max_width, 70)?;
    channel
        .send(InvokeResponseBody::Raw(first))
        .map_err(|e| e.to_string())?;

    let stop = Arc::new(AtomicBool::new(false));
    let stop_t = stop.clone();
    let fps = fps.clamp(1, 30);
    let frame_budget = Duration::from_millis(1000 / fps as u64);

    let thread = std::thread::Builder::new()
        .name("remote-capture".into())
        .spawn(move || {
            // Re-resolve inside the thread: platform monitor handles are not always `Send`.
            let monitor = match find_monitor(display_id) {
                Ok(m) => m,
                Err(e) => {
                    log::warn!("captura: {e}");
                    return;
                }
            };
            let mut failures = 0u32;
            while !stop_t.load(Ordering::SeqCst) {
                let started = Instant::now();
                match capture_jpeg(&monitor, max_width, 70) {
                    Ok(bytes) => {
                        failures = 0;
                        if channel.send(InvokeResponseBody::Raw(bytes)).is_err() {
                            break;
                        }
                    }
                    Err(e) => {
                        failures += 1;
                        log::warn!("captura fallida: {e}");
                        if failures > 30 {
                            break;
                        }
                    }
                }
                let elapsed = started.elapsed();
                if elapsed < frame_budget {
                    std::thread::sleep(frame_budget - elapsed);
                }
            }
        })
        .map_err(|e| e.to_string())?;

    Ok(CaptureHandle {
        stop,
        thread: Some(thread),
    })
}
