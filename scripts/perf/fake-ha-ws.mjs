// Server side RFC 6455 for scripts/perf/fake-ha.mjs: handshake, masked client frames (7, 16 and 64 bit lengths, fragmentation), unmasked server text frames, ping, close. No extensions.
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE = 16 * 1024 * 1024;

export const acceptKey = (key) =>
  createHash('sha1')
    .update(key + GUID)
    .digest('base64');

/** One unmasked server frame. */
export function encodeFrame(opcode, payload = Buffer.alloc(0)) {
  const len = payload.length;
  const head =
    len < 126
      ? Buffer.from([0x80 | opcode, len])
      : len < 65536
        ? Buffer.from([0x80 | opcode, 126, len >> 8, len & 255])
        : Buffer.alloc(10);
  if (len >= 65536) {
    head[0] = 0x80 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, payload]);
}

/** Splits a TCP stream into client frames: `onFrame(fin, opcode, payload)`; a protocol violation calls `onError(code)`. */
export function createFrameParser(onFrame, onError) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      if (buf.length < 2) return;
      const fin = (buf[0] & 0x80) !== 0;
      const opcode = buf[0] & 0x0f;
      if (buf[0] & 0x70) return onError(1002);
      if (!(buf[1] & 0x80)) return onError(1002); // clients must mask
      let len = buf[1] & 0x7f;
      let at = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        at = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        const big = buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) return onError(1009);
        len = Number(big);
        at = 10;
      }
      if (len > MAX_MESSAGE) return onError(1009);
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4);
      const payload = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) payload[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + len);
      onFrame(fin, opcode, payload);
    }
  };
}

/**
 * Completes the upgrade on `socket` and returns `{ send(text), close(code) }`. `onText(text)` gets each whole text message, `onClose()` fires once when the socket is gone.
 * ponytail: binary frames are ignored, close reasons are not parsed; enough for HA's JSON protocol.
 */
export function acceptWebSocket(req, socket, onText, onClose) {
  const accept = acceptKey(String(req.headers['sec-websocket-key']));
  socket.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  let parts = [];
  let closed = false;
  const write = (opcode, payload) => {
    if (!socket.destroyed) socket.write(encodeFrame(opcode, payload));
  };
  const close = (code = 1000) => {
    if (closed) return;
    closed = true;
    const body = Buffer.alloc(2);
    body.writeUInt16BE(code);
    write(8, body);
    socket.end();
  };
  const parse = createFrameParser((fin, opcode, payload) => {
    if (opcode === 8) return close(1000);
    if (opcode === 9) return write(10, payload);
    if (opcode === 10) return;
    if (opcode === 1 || (opcode === 0 && parts.length)) {
      parts.push(payload);
      if (fin) {
        const text = Buffer.concat(parts).toString('utf8');
        parts = [];
        onText(text);
      }
    }
  }, close);
  socket.on('data', parse);
  socket.on('close', () => {
    closed = true;
    onClose();
  });
  socket.on('error', () => socket.destroy());
  return { send: (text) => write(1, Buffer.from(text)), close };
}
