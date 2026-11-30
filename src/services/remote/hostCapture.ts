import { Channel, isNative, nativeRemote } from './native';

export interface CaptureOptions {
  fps: number;
  maxWidth: number;
  displayId?: number;
  /** Number of displays reported natively; with >1 we use native capture for exact input mapping. */
  displayCount: number;
}

export interface HostCapture {
  stream: MediaStream;
  mode: 'display-media' | 'native';
  width: number;
  height: number;
  stop: () => void;
  /** Called when the capture ends on its own (user stopped sharing, native stream died). */
  onEnded?: () => void;
}

async function tryDisplayMedia(opts: CaptureOptions): Promise<HostCapture | null> {
  const md = navigator.mediaDevices as MediaDevices | undefined;
  if (!md?.getDisplayMedia) return null;
  try {
    const stream = await md.getDisplayMedia({
      video: { frameRate: { ideal: opts.fps, max: opts.fps }, width: { max: opts.maxWidth } },
      audio: false,
    });
    const track = stream.getVideoTracks()[0];
    const settings = (track?.getSettings() ?? {}) as MediaTrackSettings & { displaySurface?: string };
    // Input mapping only makes sense when a whole monitor is shared.
    if (!track || (settings.displaySurface && settings.displaySurface !== 'monitor')) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    const cap: HostCapture = {
      stream,
      mode: 'display-media',
      width: settings.width ?? 0,
      height: settings.height ?? 0,
      stop: () => stream.getTracks().forEach((t) => t.stop()),
    };
    track.addEventListener('ended', () => cap.onEnded?.());
    return cap;
  } catch (err) {
    console.info('[remote] getDisplayMedia no disponible, usando captura nativa', err);
    return null;
  }
}

async function nativeCapture(opts: CaptureOptions): Promise<HostCapture> {
  const canvas = document.createElement('canvas');
  // Kept in the DOM (invisible) because some WebKit builds stall detached canvas streams.
  Object.assign(canvas.style, {
    position: 'fixed',
    left: '-10000px',
    top: '0',
    width: '1px',
    height: '1px',
    opacity: '0',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D no disponible');

  let decoding = false;
  let stopped = false;
  let firstFrame: (() => void) | null = null;
  const firstFramePromise = new Promise<void>((resolve) => (firstFrame = resolve));

  const channel = new Channel<ArrayBuffer>();
  channel.onmessage = (buf) => {
    if (stopped || decoding) return; // drop frames while busy → bounded latency
    decoding = true;
    createImageBitmap(new Blob([buf], { type: 'image/jpeg' }))
      .then((bmp) => {
        if (canvas.width !== bmp.width || canvas.height !== bmp.height) {
          canvas.width = bmp.width;
          canvas.height = bmp.height;
        }
        ctx.drawImage(bmp, 0, 0);
        bmp.close();
        firstFrame?.();
        firstFrame = null;
      })
      .catch(() => undefined)
      .finally(() => {
        decoding = false;
      });
  };

  await nativeRemote.startCapture({
    displayId: opts.displayId,
    fps: opts.fps,
    maxWidth: opts.maxWidth,
    onFrame: channel,
  });
  await Promise.race([firstFramePromise, new Promise((r) => setTimeout(r, 3000))]);

  const stream = canvas.captureStream(opts.fps);
  return {
    stream,
    mode: 'native',
    width: canvas.width,
    height: canvas.height,
    stop: () => {
      stopped = true;
      stream.getTracks().forEach((t) => t.stop());
      void nativeRemote.stopCapture().catch(() => undefined);
      canvas.remove();
    },
  };
}

/** Preferred: getDisplayMedia (single display); fallback: Rust/xcap → canvas.captureStream. */
export async function acquireHostCapture(opts: CaptureOptions): Promise<HostCapture> {
  const native = isNative();
  if (!native || opts.displayCount <= 1) {
    const dm = await tryDisplayMedia(opts);
    if (dm) return dm;
  }
  if (!native) throw new Error('Tu navegador no permite compartir la pantalla completa');
  return nativeCapture(opts);
}
