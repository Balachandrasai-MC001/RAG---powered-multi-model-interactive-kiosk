import React from "react";

export const COLLEGE_NAME = import.meta.env.VITE_COLLEGE_NAME || "Your College";

export const TOPICS = [
  { label: "Revaluation", q: "How do I apply for revaluation of my exam paper?" },
  { label: "Fee payment", q: "When are tuition fees due and what is the late fee?" },
  { label: "Bus routes", q: "What are the timings for college bus route 3?" },
  { label: "Library hours", q: "What are the library timings?" },
  { label: "Scholarships", q: "How do I apply for the merit scholarship?" },
  { label: "Hostel rules", q: "What are the hostel curfew and visitor rules?" },
  { label: "Admissions", q: "What is the undergraduate admission deadline?" },
  { label: "Placements", q: "How do I register for campus placements?" },
];

export function Welcome() {
  return (
    <div className="welcome">
      <p className="eyebrow">{COLLEGE_NAME}</p>
      <h1>Hi, I’m Aria — your campus guide</h1>
      <p className="sub">Tap a topic below, or choose Text or Voice to ask me anything.</p>
    </div>
  );
}

export function Chips({ onPick, disabled, compact }) {
  return (
    <div className={`chips ${compact ? "compact" : ""}`}>
      {TOPICS.map((t) => (
        <button key={t.label} className="chip" disabled={disabled} onClick={() => onPick(t.q)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
