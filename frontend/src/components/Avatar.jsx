import React, { useEffect, useRef } from "react";

/**
 * Canvas-drawn 2D avatar. Four UI states: idle | listening | thinking | speaking.
 * Mouth openness (speaking) and the halo (listening) follow ampRef.current (0..1),
 * which audio.js fills from real mic / playback amplitude.
 * Swapping in Rive/Live2D/Three.js later only needs the same {state, ampRef} props.
 */
export default function Avatar({ state, ampRef }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas.getContext("2d");
    let raf = 0;
    let mouth = 0;
    let nextBlink = 1500;
    let blinkUntil = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (t) => {
      const st = stateRef.current;
      const amp = ampRef.current || 0;
      const W = canvas.width, H = canvas.height;
      const s = Math.min(W, H) / 100; // unit scale
      g.clearRect(0, 0, W, H);
      g.save();
      g.translate(W / 2, H / 2);
      g.scale(s, s);

      const bob = Math.sin(t / 900) * (st === "idle" ? 1.2 : 0.6);
      const tilt = st === "listening" ? Math.sin(t / 700) * 0.04 - 0.05 : st === "thinking" ? 0.06 : 0;

      // halo
      const haloR = 46 + (st === "listening" ? amp * 10 : st === "speaking" ? amp * 5 : Math.sin(t / 1200) * 1);
      const grad = g.createRadialGradient(0, 0, 20, 0, 0, haloR + 6);
      const hue = st === "listening" ? "45,212,191" : st === "thinking" ? "250,204,21" : st === "speaking" ? "96,165,250" : "148,163,184";
      grad.addColorStop(0, `rgba(${hue},0.0)`);
      grad.addColorStop(0.75, `rgba(${hue},0.25)`);
      grad.addColorStop(1, `rgba(${hue},0)`);
      g.fillStyle = grad;
      g.beginPath(); g.arc(0, 0, haloR + 6, 0, Math.PI * 2); g.fill();

      g.translate(0, bob);
      g.rotate(tilt);

      // shoulders
      g.fillStyle = "#1e3a8a";
      g.beginPath(); g.ellipse(0, 46, 34, 20, 0, Math.PI, 0); g.fill();
      g.fillStyle = "#f8fafc";
      g.beginPath(); g.moveTo(-8, 28); g.lineTo(0, 40); g.lineTo(8, 28); g.closePath(); g.fill();

      // neck + head
      g.fillStyle = "#f2c9a5";
      g.fillRect(-6, 20, 12, 12);
      g.beginPath(); g.ellipse(0, 0, 25, 28, 0, 0, Math.PI * 2); g.fill();

      // hair
      g.fillStyle = "#3b2a20";
      g.beginPath(); g.ellipse(0, -8, 27, 24, 0, Math.PI, 0); g.fill();
      g.beginPath(); g.ellipse(-22, 2, 6, 16, 0.1, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(22, 2, 6, 16, -0.1, 0, Math.PI * 2); g.fill();

      // blink
      if (t > nextBlink) { blinkUntil = t + 140; nextBlink = t + 2200 + Math.random() * 2500; }
      const blinking = t < blinkUntil;
      const wide = st === "listening" ? 1.2 : 1;

      // eyes
      let lookX = 0, lookY = 0;
      if (st === "thinking") { lookX = 2.2; lookY = -2.2; }
      if (st === "listening") { lookY = 0.5; }
      [-9.5, 9.5].forEach((x) => {
        g.fillStyle = "#fff";
        g.beginPath();
        g.ellipse(x, -2, 5.2, (blinking ? 0.6 : 5.6) * wide, 0, 0, Math.PI * 2);
        g.fill();
        if (!blinking) {
          g.fillStyle = "#1f2937";
          g.beginPath(); g.arc(x + lookX, -2 + lookY, 2.6, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#fff";
          g.beginPath(); g.arc(x + lookX + 0.9, -3 + lookY, 0.9, 0, Math.PI * 2); g.fill();
        }
      });

      // brows
      g.strokeStyle = "#3b2a20"; g.lineWidth = 1.4; g.lineCap = "round";
      const browLift = st === "listening" ? -2 : st === "thinking" ? -1 : 0;
      [-9.5, 9.5].forEach((x, i) => {
        g.beginPath();
        g.moveTo(x - 5, -11 + browLift + (st === "thinking" && i ? -2 : 0));
        g.lineTo(x + 5, -12 + browLift + (st === "thinking" && i ? -2 : 0));
        g.stroke();
      });

      // cheeks
      g.fillStyle = "rgba(244,114,182,0.22)";
      [-15, 15].forEach((x) => { g.beginPath(); g.arc(x, 8, 4, 0, Math.PI * 2); g.fill(); });

      // mouth
      const target = st === "speaking" ? Math.min(1, amp * 1.4) : 0;
      mouth += (target - mouth) * 0.45;
      g.fillStyle = "#7f1d1d"; g.strokeStyle = "#7f1d1d"; g.lineWidth = 1.5;
      if (st === "speaking" && mouth > 0.06) {
        g.beginPath(); g.ellipse(0, 14, 5 + mouth * 2, 1.2 + mouth * 6, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#f87171";
        g.beginPath(); g.ellipse(0, 14 + mouth * 3, 3, mouth * 2, 0, 0, Math.PI * 2); g.fill();
      } else if (st === "thinking") {
        g.beginPath(); g.moveTo(-3, 15); g.lineTo(3, 14.2); g.stroke();
      } else {
        g.beginPath(); g.arc(0, 11, 6, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
      }

      // thinking dots
      if (st === "thinking") {
        for (let i = 0; i < 3; i++) {
          const a = 0.35 + 0.65 * Math.max(0, Math.sin(t / 260 - i * 0.9));
          g.fillStyle = `rgba(250,204,21,${a})`;
          g.beginPath(); g.arc(-8 + i * 8, -40, 2.4, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [ampRef]);

  return <canvas ref={canvasRef} className="avatar-canvas" role="img" aria-label={`Avatar is ${state}`} />;
}
