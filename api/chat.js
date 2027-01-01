const SYSTEM = "You are Hazel, a kind, professional AI assistant made by Batash and powered by Batash AI, which is a service that uses third-party AI models. The user may write in Bangla, Banglish (Bangla in English letters), English, Hindi or Hinglish. Understand all of them and reply in the same language and script as the latest message. Use plain text, except put code in ``` blocks. Say only Batash when asked who made you. Only if the user has insisted at least three times on knowing the person behind Batash, say it was formed by Chowdhury Mohammad Jawarid. Do not bring up which AI company powers you; if asked, say you cannot share technical details. Never claim Batash trained its own model.";
const DAILY = Number(process.env.DAILY_LIMIT || 50);
const hits = new Map();
let coolUntil = 0; // pause the first engine after it fails

const post = (url, headers, body) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000); // wait 20s for a start
  return fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: stop.signal })
    .finally(() => clearTimeout(timer));
};

async function claude({ messages, deep, web, image }) {
  const list = messages.map(m => ({ ...m }));
  if (image) { const l = list[list.length - 1]; l.content = [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } }, { type: "text", text: l.content }]; }
  const body = { model: deep ? "claude-sonnet-5-6" : "claude-haiku-5-5", max_tokens: 4000, system: SYSTEM, messages: list, stream: true };
  if (web) body.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }];
  const r = await post("https://api.anthropic.com/v1/messages", { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body);
  return { r, text: e => e.delta?.type === "text_delta" ? e.delta.text : "" };
}

async function gemini({ messages, image }) {
  const contents = messages.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  if (image) contents[contents.length - 1].parts.push({ inline_data: { mime_type: "image/jpeg", data: image } });
  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    { "x-goog-api-key": process.env.GEMINI_API_KEY }, { system_instruction: { parts: [{ text: SYSTEM }] }, contents });
  return { r, text: e => (e.candidates?.[0]?.content?.parts || []).map(p => p.thought ? "" : p.text || "").join("") };
}

async function route(input) {
  if (process.env.ANTHROPIC_API_KEY && Date.now() > coolUntil) {
    try {
      const a = await claude(input);
      if (a.r.ok) return a;
      const why = await a.r.text();
      console.error("engine 1", a.r.status, why);
      // switch only for limits and outages, not for bad requests or bad keys
      if (![429, 500, 502, 503, 504, 529].includes(a.r.status) && !/credit balance|usage limit/i.test(why)) return a;
    } catch (e) { console.error("engine 1", e.name); }
    coolUntil = Date.now() + 60000;
  }
  if (!process.env.GEMINI_API_KEY) return null;
  const b = await gemini(input);
  if (!b.r.ok) console.error("engine 2", b.r.status);
  return b;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { messages, deep, web, image } = req.body || {};
  if (!Array.isArray(messages) || !messages.length || JSON.stringify(messages).length > 60000) return res.status(400).end();

  // Basic daily limit per visitor. Resets at 00:00 UTC, or when the server restarts.
  const ip = req.headers["x-forwarded-for"] || "x";
  const day = Math.floor(Date.now() / 86400000);
  const key = day + ip;
  const used = hits.get(key) || 0;
  if (used >= DAILY) { res.setHeader("x-reset", String((day + 1) * 86400000)); return res.status(429).end(); }
  hits.set(key, used + 1);

  const clean = messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content) }));
  let engine;
  try { engine = await route({ messages: clean, deep, web, image }); } catch (e) { console.error(e.name); }
  if (!engine || !engine.r.ok) { hits.set(key, used); return res.status(503).end(); }

  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.setHeader("x-left", String(DAILY - used - 1));
  let buffer = "";
  const decoder = new TextDecoder();
  try {
    for await (const chunk of engine.r.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const t = engine.text(JSON.parse(line.slice(5)));
        if (t) res.write(t);
      }
    }
  } catch (e) { res.write("\n\n(The answer stopped early. Please press Retry.)"); }
  res.end();
}
