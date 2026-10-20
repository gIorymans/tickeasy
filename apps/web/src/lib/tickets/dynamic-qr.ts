import { create } from "qrcode";

// Dynamic check-in QR code signed on the device (dynamic-qr-flow.md 1.2): every step the code reads
// `{ticketId}.{step}.{signature}` with `step = floor(now / stepSeconds)` on the gateway clock and
// `signature = HMAC-SHA256(qrKey, ticketId + step)`. The QR key is sensitive: nothing here logs it,
// and errors raised by Web Crypto never carry it.

/** Number of frame colours the border cycles through (DESIGN.md `qr-frame-step-1` to `-4`). */
export const QR_FRAME_STEP_COUNT = 4;

const encoder = new TextEncoder();

/**
 * Step of the dynamic code at an instant.
 * @param gatewayNowMs epoch milliseconds on the gateway clock (device clock plus `clockOffset`)
 */
export function qrStepAt(gatewayNowMs: number, stepSeconds: number): number {
  return Math.floor(gatewayNowMs / (stepSeconds * 1_000));
}

/** Gateway instant, epoch milliseconds, at which a step starts. */
export function qrStepStart(step: number, stepSeconds: number): number {
  return step * stepSeconds * 1_000;
}

/** Index 0 to 3 of the frame colour of a step, so consecutive codes never share a colour. */
export function qrFrameIndex(step: number): number {
  return ((step % QR_FRAME_STEP_COUNT) + QR_FRAME_STEP_COUNT) % QR_FRAME_STEP_COUNT;
}

function toBase64Url(bytes: ArrayBuffer): string {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Imports the QR key for HMAC-SHA256 signing. The key is used as the UTF-8 bytes of the string the
 * gateway sent (assumed: dynamic-qr-flow.md does not fix its encoding). Not extractable.
 * @throws DOMException when Web Crypto is unavailable (insecure context) or refuses the key
 */
export function importQrKey(qrKey: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(qrKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

/**
 * Text encoded in the QR code of one step: `{ticketId}.{step}.{signature}`, the signature in
 * base64url without padding (assumed encoding, shortest for the code).
 * @throws DOMException when signing fails
 */
export async function signQrPayload(key: CryptoKey, ticketId: string, step: number): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${ticketId}${step}`));
  return `${ticketId}.${step}.${toBase64Url(signature)}`;
}

/** Dark modules of a QR code as one SVG path, with the size of the module grid. */
export interface QrMatrixPath {
  size: number;
  path: string;
}

/**
 * Encodes a payload as a QR code (error correction M) and draws its dark modules as one path in a
 * `size` by `size` grid, without quiet zone: the white padding of the frame provides it.
 * @throws Error when the payload does not fit a QR code
 */
export function qrMatrixPath(payload: string): QrMatrixPath {
  const { modules } = create(payload, { errorCorrectionLevel: "M" });
  const { size } = modules;
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (modules.get(row, col)) path += `M${col} ${row}h1v1h-1z`;
    }
  }
  return { size, path };
}
