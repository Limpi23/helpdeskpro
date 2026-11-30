# Remote Control Protocol (v1)

Contrato compartido entre el **backend (NestJS)**, el **agente nativo (Rust/Tauri)** y el **frontend (React)**.
Cualquier cambio aquí debe reflejarse en los tres lados.

## Roles

- **Host** = el cliente que comparte su pantalla (rol `cliente` dueño del ticket).
- **Viewer** = el técnico que controla (rol `operador` asignado al ticket, o `admin`).

## Arquitectura

```
Viewer (React)  ──Socket.IO /remote (señalización, JWT)──  Backend  ──Socket.IO /remote──  Host (React + Rust)
      │                                                                                      │
      └──────────────────── WebRTC P2P (STUN/TURN) ──────────────────────────────────────────┘
             video track  : Host → Viewer   (pantalla)
             data channel : "control" Viewer ⇄ Host (input + meta + latencia)
```

Captura en el Host:
1. Preferido: `navigator.mediaDevices.getDisplayMedia()` si el webview lo soporta.
2. Fallback nativo: Rust captura frames (crate `xcap`) → JPEG → `tauri::ipc::Channel` → `<canvas>` → `canvas.captureStream(fps)` → video track.

Input en el Host: mensajes del data channel → `invoke('remote_input', { event })` → Rust (`enigo` 0.2+) **solo si** hay una sesión aprobada y con control habilitado en el estado de Rust.

## Señalización — Socket.IO namespace `/remote`

Conexión: `io(`${WS_URL}/remote`, { auth: { token: <JWT> } })`. El servidor valida el JWT (mismo `JWT_SECRET`, `payload.sub` = userId) y une el socket a la sala `user:<userId>`. Si el token es inválido → `disconnect`.

Todos los eventos cliente→servidor usan **ack** con forma `{ ok: true, ...data } | { ok: false, error: string }`.

| Evento | Dirección | Payload | Notas |
|---|---|---|---|
| `remote:request` | Viewer → S | `{ ticketId }` | Valida: viewer es `admin` o `operadorId` del ticket; ticket no cerrado; no hay otra sesión activa en el ticket. Crea `RemoteSession` (`solicitada`). Ack: `{ ok, sessionId }`. |
| `remote:incoming` | S → Host | `{ sessionId, ticketId, ticketTitulo, viewer: { id, name, avatar? }, expiresAt }` | Emitido a `user:<clienteId>`. Expira a los 60 s → `remote:ended { reason: 'timeout' }`. |
| `remote:accept` | Host → S | `{ sessionId, allowControl: boolean }` | Solo el `clienteId` de la sesión. Estado → `aceptada`. |
| `remote:reject` | Host → S | `{ sessionId }` | Estado → `finalizada`, motivo `rejected`. |
| `remote:accepted` | S → Viewer | `{ sessionId, allowControl }` | El Host crea la oferta WebRTC tras aceptar. |
| `remote:signal` | ambos | `{ sessionId, signal: { type: 'offer'\|'answer', sdp } \| { type: 'ice', candidate } }` | El servidor reenvía solo al otro participante de la sesión. Cuando llega la `answer` → estado `activa`. |
| `remote:permissions` | Host → S → Viewer | `{ sessionId, allowControl }` | El Host puede quitar/dar control en vivo. |
| `remote:end` | ambos → S | `{ sessionId, reason? }` | Estado → `finalizada`. |
| `remote:ended` | S → ambos | `{ sessionId, reason: 'ended_by_host'\|'ended_by_viewer'\|'rejected'\|'timeout'\|'disconnected' }` | También al desconectarse un participante. |

## ICE servers

`GET /api/remote/ice-servers` (JWT) → `{ iceServers: RTCIceServer[] }`.
- Siempre incluye STUN (`STUN_URLS`, por defecto `stun:stun.l.google.com:19302`).
- Si hay `TURN_URLS` y `TURN_SECRET` → credenciales temporales estilo coturn REST (`username = <expiry>:<userId>`, `credential = base64(HMAC-SHA1(secret, username))`, TTL `TURN_TTL` = 3600 s).

## Historial

`GET /api/remote/sessions?ticketId=` (JWT) → sesiones visibles para el usuario (participante o admin), con `startedAt`, `endedAt`, `endReason`, `allowControl`.

## Data channel `control` (JSON, `ordered: true`)

Lo crea el **Host** antes de la oferta. Coordenadas **normalizadas 0..1** relativas al video recibido.

Viewer → Host:
```ts
type ControlEvent =
  | { t: 'mm'; x: number; y: number }                                    // mouse move
  | { t: 'md' | 'mu'; b: 'left' | 'right' | 'middle'; x: number; y: number } // down / up
  | { t: 'wh'; dx: number; dy: number }                                  // wheel (px)
  | { t: 'kd' | 'ku'; code: string; key: string }                        // KeyboardEvent.code / .key
  | { t: 'text'; s: string }                                             // pegar / escribir texto
  | { t: 'ping'; ts: number };
```
Host → Viewer:
```ts
type HostEvent =
  | { t: 'meta'; width: number; height: number; platform: string; displays: number }
  | { t: 'perm'; allowControl: boolean }
  | { t: 'pong'; ts: number };
```

## Comandos Tauri (Host)

| Comando | Args | Retorno |
|---|---|---|
| `remote_get_displays` | — | `DisplayInfo[] { id, name, width, height, x, y, scaleFactor, isPrimary }` |
| `remote_begin_session` | `{ sessionId, allowControl, displayId? }` | `()` — llamado solo tras el clic de "Aceptar" del usuario |
| `remote_set_control` | `{ allowControl }` | `()` |
| `remote_end_session` | — | `()` — también lo dispara el atajo global de pánico |
| `remote_start_capture` | `{ displayId?, fps, maxWidth, onFrame: Channel<ArrayBuffer> }` | `()` — fallback nativo; frames JPEG |
| `remote_stop_capture` | — | `()` |
| `remote_input` | `{ event: ControlEvent }` | `()` — rechaza si no hay sesión o `allowControl=false` |

Evento Tauri `remote://ended` (Rust → JS) cuando el usuario pulsa el atajo de pánico **Ctrl/Cmd+Shift+F12**.

## Seguridad

- Sin aprobación explícita del Host no se captura ni se acepta input (aplicado en Rust, no solo en UI).
- Indicador persistente en el Host mientras la sesión está activa + botón "Terminar" + atajo de pánico.
- El servidor nunca reenvía señales de sesiones en las que el socket no participa.
- Teclas peligrosas (Ctrl+Alt+Supr, etc.) no se inyectan.
