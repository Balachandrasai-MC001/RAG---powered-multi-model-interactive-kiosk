const BASE = import.meta.env.VITE_API_BASE || "/api";

async function parse(res) {
  if (res.ok) return res.json();
  let detail = {};
  try {
    detail = (await res.json()).detail || {};
  } catch {}
  const err = new Error(detail.message || `Request failed (${res.status})`);
  err.code = detail.code || "http_error";
  throw err;
}

export async function health() {
  try {
    return await (await fetch(`${BASE}/health`)).json();
  } catch {
    return null;
  }
}

export async function chat(message, signal, mode = "text") {
  const res = await fetch(`${BASE}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, mode }),
    signal,
  });
  return parse(res);
}

export async function voiceChat(blob, signal) {
  const form = new FormData();
  form.append("audio", blob, "question.webm");
  const res = await fetch(`${BASE}/voice-chat`, { method: "POST", body: form, signal });
  return parse(res);
}
