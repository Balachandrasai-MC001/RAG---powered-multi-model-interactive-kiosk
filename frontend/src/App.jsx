import React, { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "./components/Avatar.jsx";
import AnswerPanel from "./components/AnswerPanel.jsx";
import { Chips, Welcome } from "./components/Attract.jsx";
import { useIdleReset } from "./hooks/useIdleReset.js";
import { chat, health, voiceChat } from "./api.js";
import {
  playBase64, speakFallback, startRecording, audioContext,
  browserRecognitionSupported, listenBrowser,
} from "./audio.js";

const STATUS_LABEL = {
  idle: "Ready",
  listening: "Listening… tap Voice when done",
  thinking: "Thinking…",
  speaking: "Speaking",
};

export default function App() {
  const [session, setSession] = useState(false);       // false = attract mode
  const [status, setStatus] = useState("idle");         // avatar state
  const [exchange, setExchange] = useState(null);
  const [textOpen, setTextOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState("");
  const [serverStt, setServerStt] = useState(true);

  const ampRef = useRef(0);
  const abortRef = useRef(null);
  const recRef = useRef(null);
  const playRef = useRef(null);
  const runId = useRef(0); // invalidates in-flight work after a reset / new request

  const stopMedia = useCallback(() => {
    abortRef.current?.abort();
    recRef.current?.cancel?.();
    playRef.current?.stop?.();
    recRef.current = playRef.current = abortRef.current = null;
    ampRef.current = 0;
  }, []);

  const resetToAttract = useCallback(() => {
    runId.current++;
    stopMedia();
    setSession(false);
    setStatus("idle");
    setExchange(null);   // clears previous student's context
    setTextOpen(false);
    setDraft("");
    setNotice("");
  }, [stopMedia]);

  // 45 s of inactivity -> attract mode (not while listening / thinking / speaking).
  useIdleReset({ active: session, paused: status !== "idle", onIdle: resetToAttract });

  useEffect(() => () => stopMedia(), [stopMedia]);
  useEffect(() => { health().then((h) => h && setServerStt(!!h.stt)); }, []);

  const begin = () => {
    runId.current++;
    stopMedia();
    setSession(true);
    setNotice("");
    return runId.current;
  };

  const speak = async (res, id) => {
    const player = res.audio_base64
      ? playBase64(res.audio_base64, res.audio_mime || "audio/mpeg", ampRef)
      : speakFallback(res.answer, ampRef);
    playRef.current = player;
    setStatus("speaking");
    await player.ended;
    if (runId.current === id) setStatus("idle");
  };

  // ---- Text flow -------------------------------------------------------
  const askText = async (question, mode = "text") => {
    question = question.trim();
    if (!question) return;
    const id = begin();
    setDraft("");
    setExchange({ question });
    setStatus("thinking");
    const ctl = (abortRef.current = new AbortController());
    try {
      const res = await chat(question, ctl.signal, mode);
      if (runId.current !== id) return;
      setExchange({ question, ...res });
      if (mode === "voice") await speak(res, id);
      else setStatus("idle");
    } catch (e) {
      if (runId.current !== id) return;
      setExchange(null);
      setNotice("Sorry, I couldn't reach the information service. Please try again or visit the Student Help Desk.");
      setStatus("idle");
    }
  };

  // ---- Voice flow ------------------------------------------------------
  const toggleVoice = async () => {
    if (status === "listening") return recRef.current?.stop();
    audioContext(); // unlock audio inside the user gesture
    if (!serverStt && browserRecognitionSupported()) return toggleBrowserVoice();
    const id = begin();
    setTextOpen(false);

    let rec;
    try {
      rec = await startRecording(ampRef);
    } catch {
      // Mic failed: instant fallback to text input.
      setTextOpen(true);
      setNotice("I can't use the microphone right now. Please type your question instead.");
      setStatus("idle");
      return;
    }
    recRef.current = rec;
    setStatus("listening");

    let blob;
    try {
      blob = await rec.done;
    } catch (e) {
      if (runId.current !== id || e.code === "cancelled") return;
      setTextOpen(true);
      setNotice("I didn't catch that. Tap Voice to try again, or type your question.");
      setStatus("idle");
      return;
    }
    if (runId.current !== id) return;

    setExchange({ question: "" });
    setStatus("thinking");
    const ctl = (abortRef.current = new AbortController());
    try {
      const res = await voiceChat(blob, ctl.signal);
      if (runId.current !== id) return;
      setExchange({ question: res.transcript, ...res });   // text is always shown with the voice
      await speak(res, id);
    } catch (e) {
      if (runId.current !== id) return;
      setExchange(null);
      setTextOpen(true);
      setNotice(
        e.code === "stt_failed"
          ? "Voice recognition isn't available right now. Please type your question instead."
          : "Something went wrong. Please type your question."
      );
      setStatus("idle");
    }
  };

  // Server has no STT configured: use the browser's speech recognition, then the normal chat API.
  const toggleBrowserVoice = async () => {
    const id = begin();
    setTextOpen(false);
    const rec = listenBrowser(ampRef);
    recRef.current = rec;
    setStatus("listening");
    let text;
    try {
      text = await rec.done;
    } catch (e) {
      if (runId.current !== id || e.code === "cancelled") return;
      setTextOpen(true);
      setNotice(
        e.code === "mic_denied"
          ? "I can't use the microphone right now. Please type your question instead."
          : "I didn't catch that. Tap Voice to try again, or type your question."
      );
      setStatus("idle");
      return;
    }
    if (runId.current !== id) return;
    await askText(text, "voice");
  };

  const toggleText = () => {
    if (status === "listening" || status === "speaking") {
      runId.current++;
      stopMedia();
      setStatus("idle");
    }
    setSession(true);
    setNotice("");
    setTextOpen((o) => !o);
  };

  const busy = status === "thinking";

  return (
    <main className={`kiosk ${session ? "in-session" : "attract"}`}>
      <section className="stage">
        <Avatar state={status} ampRef={ampRef} />
        <div className={`status-pill s-${status}`}>{STATUS_LABEL[status]}</div>
      </section>

      <section className="content">
        {session ? <AnswerPanel exchange={exchange} status={status} /> : <Welcome />}

        {notice && <div className="notice" role="alert">{notice}</div>}

        {textOpen && (
          <form className="textbar" onSubmit={(e) => { e.preventDefault(); askText(draft); }}>
            <input
              autoFocus
              value={draft}
              maxLength={500}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type your question…"
              aria-label="Type your question"
            />
            <button type="submit" disabled={busy || !draft.trim()}>Ask</button>
          </form>
        )}

        <Chips compact={session} disabled={busy} onPick={askText} />
      </section>

      <footer className="dock">
        <button className={`big ${textOpen ? "on" : ""}`} onClick={toggleText}>
          <span aria-hidden>⌨️</span> Text
        </button>
        <button className={`big voice ${status === "listening" ? "on" : ""}`} onClick={toggleVoice} disabled={busy}>
          <span aria-hidden>🎤</span> {status === "listening" ? "Done" : "Voice"}
        </button>
      </footer>
    </main>
  );
}
