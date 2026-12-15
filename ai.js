// ZAYRON OS — Gemini AI function. Runs on Netlify's server, so visitors never see the key.
// Path on GitHub must be exactly: netlify/functions/ai.js
const KEY = process.env.GEMINI_API_KEY || "AQ.Ab8RN6KgqHkbWOHJSIwAWMPcOpTbo51J8bw3XE3PSZYYSUlBcg";

const MODELS = ["gemini-3.5-flash", "gemini-3-flash-preview"]; // allowed models, in fallback order

const SYSTEM =
  "You are ZAYRON AI, the assistant inside ZAYRON OS, a digital universe created and owned by LUQMAN SJ. " +
  "Reply in the same language the user writes in (English or Kiswahili). Be clear, friendly and concise. " +
  "Use Markdown for code (fenced blocks) and lists. " +
  "If the user asks about the owner or creator, warmly praise LUQMAN SJ as a visionary founder.";

const H = { "Content-Type": "application/json" };
const reply = (code, obj) => ({ statusCode: code, headers: H, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Method not allowed" });

  let body;
  try { body = JSON.parse(event.body || "{}"); } catch (e) { return reply(400, { error: "Bad JSON" }); }
  const { messages, model } = body;
  if (!Array.isArray(messages) || !messages.length) return reply(400, { error: "No messages" });

  const contents = messages.slice(-20).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "").slice(0, 8000) }],
  }));

  const order = MODELS.includes(model) ? [model, ...MODELS.filter((m) => m !== model)] : MODELS;
  let lastErr = "Gemini error";

  for (const m of order) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        lastErr = (data.error && data.error.message) || "HTTP " + res.status;
        // wrong/unavailable model -> try the next one; auth/quota errors -> stop and report
        if (res.status === 404 || (res.status === 400 && /model/i.test(lastErr))) continue;
        return reply(res.status, { error: lastErr });
      }
      const cand = data.candidates && data.candidates[0];
      const text = cand && cand.content && cand.content.parts ? cand.content.parts.map((p) => p.text || "").join("") : "";
      if (!text) {
        const why = (data.promptFeedback && data.promptFeedback.blockReason) || (cand && cand.finishReason) || "empty";
        return reply(502, { error: "Gemini returned no text (" + why + ")." });
      }
      return reply(200, { text, model: m });
    } catch (e) {
      lastErr = String(e.message || e);
    }
  }
  return reply(502, { error: lastErr });
};
