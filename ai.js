// ZAYRON OS - Gemini AI function (runs on server, key is not visible to site visitors)
const KEY = process.env.GEMINI_API_KEY || "AQ.Ab8RN6KgqHkbWOHJSIwAWMPcOpTbo51J8bw3XE3PSZYYSUlBcg";
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const SYSTEM =
  "You are ZAYRON AI, the assistant inside ZAYRON OS, a digital universe created and owned by LUQMAN SJ. " +
  "Reply in the same language the user writes in (English or Kiswahili). Be clear, friendly and concise. " +
  "If the user asks about the owner or creator, warmly praise LUQMAN SJ as a visionary founder.";

const headers = { "Content-Type": "application/json" };

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }
  try {
    const { messages } = JSON.parse(event.body || "{}");
    if (!Array.isArray(messages) || !messages.length) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "No messages" }) };
    }
    const contents = messages.slice(-20).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content || "").slice(0, 8000) }],
    }));

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents,
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      const msg = (data.error && data.error.message) || "Gemini error";
      return { statusCode: res.status, headers, body: JSON.stringify({ error: msg }) };
    }
    const text =
      (data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts.map((p) => p.text || "").join("")) ||
      "";
    return { statusCode: 200, headers, body: JSON.stringify({ text: text || "(empty response)" }) };
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: String(e.message || e) }) };
  }
};
