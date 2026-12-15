// ZAYRON OS — Cloudflare Pages worker (handles /api/ai, serves everything else as static files).
// This file runs on Cloudflare's server; Cloudflare does NOT publish it, so the key stays hidden.
const KEY = "AQ.Ab8RN6KgqHkbWOHJSIwAWMPcOpTbo51J8bw3XE3PSZYYSUlBcg";

const MODELS = ["gemini-3.5-flash", "gemini-3-flash-preview"]; // allowed models, in fallback order

const SYSTEM =
  "You are ZAYRON AI, the assistant inside ZAYRON OS, a digital universe created and owned by LUQMAN SJ. " +
  "Reply in the same language the user writes in (English or Kiswahili). Be clear, friendly and concise. " +
  "Use Markdown for code (fenced blocks) and lists. " +
  "If the user asks about the owner or creator, warmly praise LUQMAN SJ as a visionary founder.";

const json = (code, obj) =>
  new Response(JSON.stringify(obj), { status: code, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function handleAI(request, env) {
  if (request.method !== "POST") return json(405, { error: "Method not allowed" });
  let body;
  try { body = await request.json(); } catch (e) { return json(400, { error: "Bad JSON" }); }
  const { messages, model } = body || {};
  if (!Array.isArray(messages) || !messages.length) return json(400, { error: "No messages" });

  const key = (env && env.GEMINI_API_KEY) || KEY;
  const contents = messages.slice(-20).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "").slice(0, 8000) }],
  }));
  const order = MODELS.includes(model) ? [model, ...MODELS.filter((m) => m !== model)] : MODELS;
  let lastErr = "Gemini error";

  for (const m of order) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastErr = (data.error && data.error.message) || "HTTP " + res.status;
        if (res.status === 404 || (res.status === 400 && /model/i.test(lastErr))) continue; // try next model
        return json(res.status, { error: lastErr });
      }
      const cand = data.candidates && data.candidates[0];
      const text = cand && cand.content && cand.content.parts ? cand.content.parts.map((p) => p.text || "").join("") : "";
      if (!text) {
        const why = (data.promptFeedback && data.promptFeedback.blockReason) || (cand && cand.finishReason) || "empty";
        return json(502, { error: "Gemini returned no text (" + why + ")." });
      }
      return json(200, { text, model: m });
    } catch (e) {
      lastErr = String((e && e.message) || e);
    }
  }
  return json(502, { error: lastErr });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ai") return handleAI(request, env);
    return env.ASSETS.fetch(request); // everything else = your website files
  },
};
