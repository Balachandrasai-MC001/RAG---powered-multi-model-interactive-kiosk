// Web Audio helpers: mic capture with silence auto-stop, and amplitude-driven playback.
// Both write a smoothed 0..1 level into `ampRef.current` (read by the avatar's rAF loop).

let ctx;
export function audioContext() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function pickMime() {
  const opts = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  return opts.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || "";
}

function rms(analyser, buf) {
  analyser.getByteTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buf.length);
}

/**
 * Start recording. Throws if the mic is unavailable (caller falls back to text).
 * Returns { stop(), done: Promise<Blob> }. `done` rejects with code "no_speech"
 * if nothing was said, or "cancelled" if cancel() was called.
 */
export async function startRecording(ampRef, { maxMs = 12000, silenceMs = 1600, noSpeechMs = 7000 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    const e = new Error("Microphone not supported");
    e.code = "mic_unsupported";
    throw e;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (err) {
    const e = new Error("Microphone unavailable");
    e.code = "mic_denied";
    throw e;
  }

  const ac = audioContext();
  const src = ac.createMediaStreamSource(stream);
  const analyser = ac.createAnalyser();
  analyser.fftSize = 1024;
  src.connect(analyser);
  const buf = new Uint8Array(analyser.fftSize);

  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  let heardSpeech = false;
  let lastVoice = performance.now();
  const startedAt = performance.now();
  let raf = 0;
  let cancelled = false;

  const cleanup = () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    src.disconnect();
    ampRef.current = 0;
  };

  const done = new Promise((resolve, reject) => {
    rec.onstop = () => {
      cleanup();
      if (cancelled) return reject(Object.assign(new Error("cancelled"), { code: "cancelled" }));
      if (!heardSpeech) return reject(Object.assign(new Error("No speech detected"), { code: "no_speech" }));
      resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    };
  });

  const stop = () => rec.state !== "inactive" && rec.stop();
  const cancel = () => {
    cancelled = true;
    stop();
  };

  const tick = () => {
    const level = rms(analyser, buf);
    ampRef.current = ampRef.current * 0.6 + Math.min(1, level * 6) * 0.4;
    const now = performance.now();
    if (level > 0.03) {
      heardSpeech = true;
      lastVoice = now;
    }
    if (
      now - startedAt > maxMs ||
      (heardSpeech && now - lastVoice > silenceMs) ||
      (!heardSpeech && now - startedAt > noSpeechMs)
    ) {
      return stop();
    }
    raf = requestAnimationFrame(tick);
  };

  rec.start(250);
  raf = requestAnimationFrame(tick);
  return { stop, cancel, done };
}

/**
 * Play base64 audio, driving ampRef from the real output signal.
 * Returns { stop(), ended: Promise<void> }.
 */
export function playBase64(b64, mime, ampRef) {
  const ac = audioContext();
  const audio = new Audio(`data:${mime};base64,${b64}`);
  const src = ac.createMediaElementSource(audio);
  const analyser = ac.createAnalyser();
  analyser.fftSize = 512;
  src.connect(analyser);
  analyser.connect(ac.destination);
  const buf = new Uint8Array(analyser.fftSize);
  let raf = 0;

  const loop = () => {
    ampRef.current = ampRef.current * 0.5 + Math.min(1, rms(analyser, buf) * 5) * 0.5;
    raf = requestAnimationFrame(loop);
  };

  let finish;
  const ended = new Promise((res) => (finish = res));
  const end = () => {
    cancelAnimationFrame(raf);
    ampRef.current = 0;
    try { src.disconnect(); analyser.disconnect(); } catch {}
    finish();
  };
  audio.onended = end;
  audio.onerror = end;
  audio.play().then(loop).catch(end);
  return { stop: () => { audio.pause(); end(); }, ended };
}

/** Fallback voice when server TTS is unavailable: browser speechSynthesis + faked mouth motion. */
export function speakFallback(text, ampRef) {
  if (!("speechSynthesis" in window)) return { stop() {}, ended: Promise.resolve() };
  let raf = 0;
  let finish;
  const ended = new Promise((res) => (finish = res));
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1;
  const end = () => {
    cancelAnimationFrame(raf);
    ampRef.current = 0;
    finish();
  };
  u.onend = end;
  u.onerror = end;
  const loop = (t) => {
    ampRef.current = 0.35 + 0.35 * Math.abs(Math.sin(t / 110));
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return { stop: () => { window.speechSynthesis.cancel(); end(); }, ended };
}

/**
 * Browser speech recognition (Chrome/Edge Web Speech API). Used when the server has no
 * speech-to-text configured. Returns { stop, cancel, done: Promise<string> }.
 * done rejects with code "no_speech" | "mic_denied" | "cancelled" | "stt_failed".
 */
export function browserRecognitionSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function listenBrowser(ampRef) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR();
  rec.lang = "en-US";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  let raf = 0, transcript = "", cancelled = false;
  const loop = (t) => {
    ampRef.current = 0.25 + 0.25 * Math.abs(Math.sin(t / 250)); // gentle "listening" pulse
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  const done = new Promise((resolve, reject) => {
    const fail = (code, msg) => reject(Object.assign(new Error(msg), { code }));
    rec.onresult = (e) => {
      transcript = Array.from(e.results).map((r) => r[0].transcript).join(" ").trim();
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech") return fail("no_speech", "No speech detected");
      if (e.error === "not-allowed" || e.error === "service-not-allowed") return fail("mic_denied", "Microphone blocked");
      if (e.error === "aborted") return;
      fail("stt_failed", e.error);
    };
    rec.onend = () => {
      cancelAnimationFrame(raf);
      ampRef.current = 0;
      if (cancelled) return fail("cancelled", "cancelled");
      transcript ? resolve(transcript) : fail("no_speech", "No speech detected");
    };
  });
  done.catch(() => {});
  rec.start();
  return { stop: () => rec.stop(), cancel: () => { cancelled = true; rec.abort(); }, done };
}
