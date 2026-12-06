/**
 * A small WebSocket server (RFC 6455) on Node's own http server, so the world server needs
 * nothing installed beyond Node itself. Text messages only, as the game sends; pings are answered.
 */
import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

/** the largest message taken from a player: a new world's opening save can be a few megabytes */
const MAX = 24 * 1024 * 1024;
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export type Socket = {
  send: (text: string) => void;
  /** bytes waiting to go out */
  backlog: () => number;
  close: () => void;
  onMessage: (text: string) => void;
  onClose: () => void;
};

/** Takes an upgrade request and, if it is a proper WebSocket one, returns the open socket. */
export function accept(req: IncomingMessage, sock: Duplex): Socket | null {
  const key = req.headers["sec-websocket-key"];
  if (typeof key !== "string" || (req.headers.upgrade ?? "").toLowerCase() !== "websocket") {
    sock.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    return null;
  }
  const answer = createHash("sha1").update(key + GUID).digest("base64");
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${answer}\r\n\r\n`);
  (sock as { setNoDelay?: (on: boolean) => void }).setNoDelay?.(true);

  let open = true;
  let buf = Buffer.alloc(0);
  let parts: Buffer[] = [];
  let partSize = 0;
  const frame = (op: number, data: Buffer) => {
    const n = data.length;
    const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10);
    if (n >= 65536) {
      head[0] = 0x80 | op;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(n), 2);
    }
    sock.write(Buffer.concat([head, data]));
  };
  const ws: Socket = {
    send(text) {
      if (open) frame(1, Buffer.from(text, "utf8"));
    },
    backlog: () => (sock as { writableLength?: number }).writableLength ?? 0,
    close() {
      if (!open) return;
      open = false;
      try {
        frame(8, Buffer.from([3, 232]));
      } catch {
        /* already gone */
      }
      sock.end();
    },
    onMessage: () => {},
    onClose: () => {},
  };
  const gone = () => {
    if (!open) return ws.onClose();
    open = false;
    ws.onClose();
  };
  let told = false;
  const done = () => {
    if (told) return;
    told = true;
    gone();
    sock.destroy();
  };
  sock.on("data", (chunk: Buffer) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      if (buf.length < 2) return;
      const fin = (buf[0]! & 0x80) !== 0;
      const op = buf[0]! & 0x0f;
      const masked = (buf[1]! & 0x80) !== 0;
      let len = buf[1]! & 0x7f;
      let at = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        at = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        const big = buf.readBigUInt64BE(2);
        if (big > BigInt(MAX)) return done();
        len = Number(big);
        at = 10;
      }
      // a player's messages always come masked
      if (!masked || len > MAX) return done();
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4);
      const data = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < data.length; i++) data[i]! ^= mask[i & 3]!;
      buf = buf.subarray(at + 4 + len);
      if (op === 8) return done();
      if (op === 9) {
        if (open) frame(10, data);
        continue;
      }
      if (op === 10) continue;
      if (op === 1 || op === 2 || op === 0) {
        parts.push(data);
        partSize += data.length;
        if (partSize > MAX) return done();
        if (!fin) continue;
        const text = Buffer.concat(parts).toString("utf8");
        parts = [];
        partSize = 0;
        try {
          ws.onMessage(text);
        } catch (e) {
          console.error("message failed:", e);
        }
      }
    }
  });
  sock.on("close", done);
  sock.on("error", done);
  return ws;
}
