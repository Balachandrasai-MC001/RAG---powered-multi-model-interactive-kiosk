import React from "react";

function fmtDate(iso) {
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    day: "numeric", month: "short", year: "numeric",
  });
}

export default function AnswerPanel({ exchange, status }) {
  if (status === "thinking") {
    return (
      <div className="panel">
        {exchange?.question && <p className="question">“{exchange.question}”</p>}
        <p className="answer muted">Let me check that for you…</p>
      </div>
    );
  }
  if (!exchange?.answer) return null;
  const { question, answer, answered, cards, fallback_office } = exchange;
  return (
    <div className="panel" aria-live="polite">
      {question && <p className="question">“{question}”</p>}
      <p className="answer">{answer}</p>

      {!answered && fallback_office && (
        <div className="card card-office">
          <span className="label">Please visit</span>
          <strong>{fallback_office}</strong>
        </div>
      )}

      {cards?.length > 0 && (
        <div className="cards">
          {cards.map((c) => (
            <div className="card" key={c.record_id}>
              <h3>{c.title}</h3>
              <dl>
                <div><dt>Where</dt><dd>{c.office_location}</dd></div>
                <div><dt>Hours</dt><dd>{c.office_hours}</dd></div>
                <div><dt>Office</dt><dd>{c.department}</dd></div>
                <div><dt>Valid until</dt><dd>{fmtDate(c.valid_until)}</dd></div>
              </dl>
              <small>Source: {c.source_document}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
