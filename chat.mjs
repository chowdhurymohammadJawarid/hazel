import handler from "../../api/chat.js";

export default async (req) => {
  let body = {};
  try { body = await req.json(); } catch {}
  const headers = { "x-forwarded-for": req.headers.get("x-nf-client-connection-ip") || "x" };
  return new Promise((resolve) => {
    const out = new Headers();
    const enc = new TextEncoder();
    let status = 200, ctrl, sent = false;
    const stream = new ReadableStream({ start(c) { ctrl = c; } });
    const send = (data) => { if (!sent) { sent = true; resolve(new Response(data, { status, headers: out })); } };
    const res = {
      status(c) { status = c; return this; },
      setHeader(k, v) { out.set(k, v); },
      write(t) { send(stream); ctrl.enqueue(enc.encode(t)); },
      end() { if (sent) ctrl.close(); else send(null); }
    };
    handler({ method: req.method, headers, body }, res).catch(() => { status = 500; res.end(); });
  });
};

export const config = { path: "/api/chat" };
