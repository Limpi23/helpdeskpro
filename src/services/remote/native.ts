import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { ControlEvent, DisplayInfo, PermissionsReport } from './types';

/** True when running inside the Tauri desktop shell (native capture/input available). */
export const isNative = (): boolean => {
  try {
    return isTauri();
  } catch {
    return false;
  }
};

export const nativeRemote = {
  getDisplays: () => invoke<DisplayInfo[]>('remote_get_displays'),
  beginSession: (sessionId: string, allowControl: boolean, displayId?: number) =>
    invoke<void>('remote_begin_session', { sessionId, allowControl, displayId }),
  setControl: (allowControl: boolean) => invoke<void>('remote_set_control', { allowControl }),
  endSession: () => invoke<void>('remote_end_session'),
  startCapture: (opts: { displayId?: number; fps: number; maxWidth: number; onFrame: Channel<ArrayBuffer> }) =>
    invoke<void>('remote_start_capture', opts),
  stopCapture: () => invoke<void>('remote_stop_capture'),
  input: (event: ControlEvent) => invoke<void>('remote_input', { event }),
  checkPermissions: () => invoke<PermissionsReport>('remote_check_permissions'),
  requestPermissions: () => invoke<PermissionsReport>('remote_request_permissions'),
  onEnded: (cb: (payload: { sessionId: string | null; reason: string }) => void): Promise<UnlistenFn> =>
    listen<{ sessionId: string | null; reason: string }>('remote://ended', (e) => cb(e.payload)),
};

export { Channel };
