import { useEffect, useRef, useState } from "react";
import { IDLE_TARGETS, ONOMATOPOEIA, mascotSpeech, mascotTargets } from "./mascot-rig.js";

// Mascotte SVG animée : chaque image lit la dernière évaluation de la caméra,
// l'amplifie selon la gravité et l'amène par ressorts sur le dessin.
const INK = "#1f3d2c";
const FUR = "#b8c7bf";
const BELLY = "#e7eeea";
const HOOF = "#76877e";
const EAR = "#d9c4c4";
const VIEWBOX = { compact: "20 -10 160 262", expanded: "-40 -30 280 290" };
// Amplification des écarts : fidèle quand tout va bien, caricaturale sinon.
const EXAGGERATION = { idle: 1, good: 1.5, warn: 2.5, bad: 3.5 };
const SEVERITY = { idle: 0, good: 0.1, warn: 0.45, bad: 0.85 };
const SPRING = [120, 7];
const ONO_AT = {
  face: { forward: [150, 50], slouch: [40, 165], shoulders: [160, 160], tilt: [40, 50] },
  profile: { forward: [150, 70], slouch: [10, 150], shoulders: [150, 150], tilt: [150, 80] },
};
const LEVEL_DEBOUNCE_MS = 260;
const ONO_REPEAT_MS = 3200;
const SHADES_AFTER_MS = 1800;
const IDLE_FRAME_MS = 66;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const A = hex(a), B = hex(b), k = clamp(t, 0, 1);
  return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * k)).join(",")})`;
};
const spring = (o, target, k, c, dt) => {
  const steps = 3, h = dt / steps;
  for (let i = 0; i < steps; i++) {
    o.u += (k * (target - o.v) - c * o.u) * h;
    o.v += o.u * h;
  }
};
const SPRINGS = ["f", "s", "ht", "hs", "st", "tr", "sev", "good", "warn", "bad", "pop", "star", "jolt", "hop", "shade"];
const MOOD = { idle: "calm", good: "calm", warn: "warning", bad: "bad" };

const Bolt = (props) => (
  <g {...props}>
    <path d="M-2 -16 L7 -16 L1 -4 L9 -4 L-6 16 L-1 1 L-8 1Z" fill="#f6c945" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
  </g>
);
const Drop = ({ part, at, d }) => (
  <g transform={`translate(${at})`}>
    <path data-part={part} d={d} fill="#8ccbe0" stroke={INK} strokeWidth="1.4" />
  </g>
);
const BIG_DROP = "M0 -8 C4 -1 5 2.5 0 5 C-5 2.5 -4 -1 0 -8Z";
const MID_DROP = "M0 -7 C3.5 -1 4.5 2 0 4.5 C-4.5 2 -3.5 -1 0 -7Z";
const SMALL_DROP = "M0 -6 C3 -1 4 2 0 4 C-4 2 -3 -1 0 -6Z";
const Sweat = ({ at }) => (
  <g data-part="sweat" opacity="0">
    <Drop part="drop1" at={at[0]} d={BIG_DROP} />
    <Drop part="drop2" at={at[1]} d={MID_DROP} />
    <Drop part="drop3" at={at[2]} d={SMALL_DROP} />
    <Drop part="drop4" at={at[3]} d={SMALL_DROP} />
  </g>
);
const Puffs = (props) => (
  <g {...props}>
    {[1, 2, 3].map((i) => (
      <circle key={i} data-part={`puff${i}`} r="7" fill="#fff" stroke={INK} strokeWidth="1.8" />
    ))}
  </g>
);
const ORBIT_STAR = "M0 -7 L2 -2 L7 -2 L3 1.5 L4.5 7 L0 3.8 L-4.5 7 L-3 1.5 L-7 -2 L-2 -2Z";
const Orbit = ({ at }) => (
  <g data-part="orbit" opacity="0">
    <g transform={`translate(${at})`}>
      {[1, 2, 3].map((i) => (
        <path key={i} data-part={`orb${i}`} d={ORBIT_STAR} fill="#f6c945" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      ))}
    </g>
  </g>
);
const SPARKLE = "M0 -9 L2.2 -2.2 L9 0 L2.2 2.2 L0 9 L-2.2 2.2 L-9 0 L-2.2 -2.2Z";
const SMALL_SPARKLE = "M0 -7 L1.6 -1.6 L7 0 L1.6 1.6 L0 7 L-1.6 1.6 L-7 0 L-1.6 -1.6Z";
const Stars = ({ at }) => (
  <g data-part="stars" opacity="0">
    {at.map((p, i) => (
      <g key={i} transform={`translate(${p})`}>
        <path data-part={`star${i + 1}`} d={i === 2 ? SMALL_SPARKLE : SPARKLE} fill="#22a35a" stroke={INK} strokeWidth="1.2" />
      </g>
    ))}
  </g>
);
const BURST = "160,61 129,73 139,96 106,92 94,116 71,97 41,109 40,84 6,80 27,61 6,42 40,38 41,13 71,25 94,6 106,29 139,26 129,49";

function FaceView({ shown }) {
  return (
    <g style={{ display: shown ? "inline" : "none" }}>
      <ellipse data-part="face-shadow" cx="100" cy="242" rx="62" ry="5" fill="#cfe0d5" />
      <g data-part="face-all">
        <rect x="64" y="224" width="30" height="15" rx="7.5" fill={HOOF} stroke={INK} strokeWidth="2.6" />
        <rect x="106" y="224" width="30" height="15" rx="7.5" fill={HOOF} stroke={INK} strokeWidth="2.6" />
        <rect data-part="face-neck" x="90" y="118" width="20" height="34" rx="6" fill={FUR} stroke={INK} strokeWidth="2.6" />
        <g data-part="face-body">
          <ellipse cx="100" cy="182" rx="38" ry="47" fill={FUR} stroke={INK} strokeWidth="2.6" />
          <ellipse cx="100" cy="190" rx="22" ry="31" fill={BELLY} />
          <g data-part="face-shoulders">
            <circle cx="68" cy="152" r="16" fill={FUR} stroke={INK} strokeWidth="2.6" />
            <circle cx="132" cy="152" r="16" fill={FUR} stroke={INK} strokeWidth="2.6" />
            <ellipse cx="100" cy="148" rx="18" ry="9" fill={FUR} />
          </g>
        </g>
        <g data-part="face-bolts" opacity="0">
          <Bolt transform="translate(46 128) rotate(-15)" />
          <Bolt transform="translate(154 124) rotate(15)" />
        </g>
        <g data-part="face-whoosh" opacity="0">
          <path d="M0 0 L20 0 M6 12 L24 12 M0 24 L16 24" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <g data-part="face-head">
          <g data-part="face-earL">
            <ellipse cx="88" cy="34" rx="8.5" ry="25" fill={FUR} stroke={INK} strokeWidth="2.6" />
            <ellipse cx="88" cy="36" rx="4" ry="17" fill={EAR} />
          </g>
          <g data-part="face-earR">
            <ellipse cx="112" cy="34" rx="8.5" ry="25" fill={FUR} stroke={INK} strokeWidth="2.6" />
            <ellipse cx="112" cy="36" rx="4" ry="17" fill={EAR} />
          </g>
          <ellipse cx="100" cy="84" rx="31" ry="38" fill={FUR} stroke={INK} strokeWidth="2.6" />
          <ellipse cx="100" cy="108" rx="25" ry="16" fill={BELLY} stroke={INK} strokeWidth="2" />
          <g data-part="face-eyesOK">
            <ellipse cx="87" cy="80" rx="3.2" ry="4.8" fill={INK} />
            <ellipse cx="113" cy="80" rx="3.2" ry="4.8" fill={INK} />
          </g>
          <g data-part="face-eyesWarn" opacity="0" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M82 75 L91 80 L82 85" />
            <path d="M118 75 L109 80 L118 85" />
          </g>
          <g data-part="face-eyesPop" opacity="0">
            <circle cx="86" cy="76" r="11" fill="#fff" stroke={INK} strokeWidth="2.4" />
            <circle cx="114" cy="76" r="11" fill="#fff" stroke={INK} strokeWidth="2.4" />
            <circle data-part="face-pupL" cx="86" cy="76" r="3.2" fill={INK} />
            <circle data-part="face-pupR" cx="114" cy="76" r="3.2" fill={INK} />
          </g>
          <g data-part="face-shades" opacity="0">
            <path d="M96 79 L104 79" stroke={INK} strokeWidth="2.4" />
            <rect x="74" y="73" width="22" height="13" rx="5" fill={INK} />
            <rect x="104" y="73" width="22" height="13" rx="5" fill={INK} />
            <path d="M78 76 L84 76 M108 76 L114 76" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <circle cx="93" cy="104" r="2.2" fill={INK} />
          <circle cx="107" cy="104" r="2.2" fill={INK} />
          <path data-part="face-mouth" d="M92 113 L108 113" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <g data-part="face-mouthOpen" opacity="0">
            <ellipse cx="100" cy="115" rx="8" ry="7" fill="#3a2626" stroke={INK} strokeWidth="2" />
            <ellipse cx="100" cy="119" rx="5" ry="3" fill="#e58a95" />
          </g>
          <Sweat at={["136 56", "62 64", "140 90", "58 96"]} />
          <g data-part="steam" opacity="0">
            <Puffs transform="translate(124 42)" />
            <Puffs transform="translate(76 42) scale(-1 1)" />
          </g>
          <Orbit at="100 26" />
        </g>
        <Stars at={["36 70", "166 52", "160 150"]} />
      </g>
    </g>
  );
}

function ProfileView({ shown }) {
  return (
    <g style={{ display: shown ? "inline" : "none" }}>
      <ellipse data-part="pr-shadow" cx="82" cy="242" rx="60" ry="5" fill="#cfe0d5" />
      <g data-part="pr-all">
        <path data-part="pr-tailO" d="M46 200 Q26 204 30 226" stroke={INK} strokeWidth="9.5" fill="none" strokeLinecap="round" />
        <path data-part="pr-tail" d="M46 200 Q26 204 30 226" stroke={FUR} strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle data-part="pr-tuft" cx="30" cy="228" r="6.5" fill={HOOF} stroke={INK} strokeWidth="2.2" />
        <rect x="82" y="225" width="30" height="14" rx="7" fill="#66766e" stroke={INK} strokeWidth="2.6" />
        <rect x="50" y="225" width="32" height="14" rx="7" fill={HOOF} stroke={INK} strokeWidth="2.6" />
        <path data-part="pr-neckO" d="M84 132 Q86 122 90 112" stroke={INK} strokeWidth="27" fill="none" strokeLinecap="round" />
        <path data-part="pr-bodyO" d="M72 196 Q76 173 80 150" stroke={INK} strokeWidth="65" fill="none" strokeLinecap="round" />
        <path data-part="pr-body" d="M72 196 Q76 173 80 150" stroke={FUR} strokeWidth="60" fill="none" strokeLinecap="round" />
        <path data-part="pr-neck" d="M84 132 Q86 122 90 112" stroke={FUR} strokeWidth="22" fill="none" strokeLinecap="round" />
        <path data-part="pr-belly" d="M85 200 Q90 177 92 160" stroke={BELLY} strokeWidth="28" fill="none" strokeLinecap="round" />
        <g data-part="pr-spine" opacity="0">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <circle key={i} data-part={`pr-v${i}`} r="3.4" fill="#8fa39a" stroke={INK} strokeWidth="1.2" />
          ))}
        </g>
        <g data-part="pr-bolts" opacity="0">
          <Bolt transform="translate(-6 -10) rotate(-25)" />
          <Bolt transform="translate(-2 22) rotate(-60) scale(0.8)" />
        </g>
        <ellipse data-part="pr-arm" cx="92" cy="172" rx="11" ry="17" fill="#a9b9b1" stroke={INK} strokeWidth="2.4" />
        <g data-part="pr-whoosh" opacity="0">
          <path d="M0 0 L22 0 M-6 12 L18 12 M2 24 L20 24" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        <g data-part="pr-head" transform="translate(90 112)">
          <g data-part="pr-earB">
            <ellipse cx="-4" cy="-54" rx="7" ry="22" fill="#a9b9b1" stroke={INK} strokeWidth="2.4" />
          </g>
          <ellipse cx="6" cy="-26" rx="27" ry="30" fill={FUR} stroke={INK} strokeWidth="2.6" />
          <ellipse cx="30" cy="-12" rx="21" ry="15" fill={BELLY} stroke={INK} strokeWidth="2" />
          <g data-part="pr-earF">
            <ellipse cx="4" cy="-56" rx="8" ry="24" fill={FUR} stroke={INK} strokeWidth="2.6" />
            <ellipse cx="4" cy="-55" rx="3.6" ry="16" fill={EAR} />
          </g>
          <circle cx="44" cy="-15" r="2.6" fill={INK} />
          <path data-part="pr-mouth" d="M33 -4 L44 -5" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <g data-part="pr-mouthOpen" opacity="0">
            <ellipse cx="39" cy="-3" rx="7" ry="6" fill="#3a2626" stroke={INK} strokeWidth="2" />
            <ellipse cx="40" cy="0" rx="4.5" ry="2.6" fill="#e58a95" />
          </g>
          <g data-part="pr-eyeOK">
            <ellipse cx="14" cy="-32" rx="3.2" ry="4.8" fill={INK} />
          </g>
          <g data-part="pr-eyeWarn" opacity="0">
            <path d="M9 -37 L18 -32 L9 -27" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g data-part="pr-eyePop" opacity="0">
            <circle cx="16" cy="-36" r="12" fill="#fff" stroke={INK} strokeWidth="2.4" />
            <circle data-part="pr-pup" cx="20" cy="-36" r="3.4" fill={INK} />
          </g>
          <g data-part="pr-shades" opacity="0">
            <path d="M4 -33 L-18 -30" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
            <rect x="4" y="-39" width="24" height="13" rx="5" fill={INK} />
            <path d="M9 -36 L15 -36" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <Sweat at={["34 -52", "-24 -44", "40 -36", "-26 -20"]} />
          <g data-part="steam" opacity="0">
            <Puffs transform="translate(22 -56)" />
            <Puffs transform="translate(-14 -50) scale(-1 1)" />
          </g>
          <Orbit at="6 -70" />
        </g>
        <Stars at={["14 80", "160 56", "150 160"]} />
      </g>
    </g>
  );
}

export default function PostureMascot({ sample, active, visible, expanded }) {
  const svg = useRef(null),
    figure = useRef(null),
    ono = useRef(null),
    caption = useRef(null);
  const [view, setView] = useState("face");
  const [display, setDisplay] = useState({ level: "idle", issue: null });
  const viewRef = useRef(view),
    activeRef = useRef(active),
    levelRef = useRef(display);
  viewRef.current = view;
  activeRef.current = active;

  useEffect(() => {
    if (!visible) return;
    const root = svg.current;
    const cache = {};
    const els = (name) =>
      (cache[name] ??= Array.from(root.querySelectorAll(`[data-part="${name}"]`)));
    const set = (name, attr, value) => {
      for (const el of els(name)) el.setAttribute(attr, value);
    };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sp = Object.fromEntries(SPRINGS.map((k) => [k, { v: 0, u: 0 }]));
    let last = performance.now(),
      lastDraw = 0,
      t = 0,
      blinkAt = last + 2000,
      blinkStart = -1e9,
      lastPop = 0,
      goodSince = last,
      curKey = "",
      pendKey = "",
      pendAt = 0;

    const animate = (el, keyframes, options) => {
      if (!reduced && el?.animate) el.animate(keyframes, options);
    };
    const pop = (issue, now) => {
      lastPop = now;
      const [x, y] = ONO_AT[viewRef.current][issue] ?? ONO_AT.face.forward;
      set("ono-pos", "transform", `translate(${x} ${y})`);
      ono.current.querySelector("text").textContent = ONOMATOPOEIA[issue] ?? ONOMATOPOEIA.forward;
      animate(ono.current, [
        { transform: "scale(0) rotate(-40deg)", opacity: 0 },
        { transform: "scale(1.45) rotate(-4deg)", opacity: 1, offset: 0.2 },
        { transform: "scale(0.95) rotate(-14deg)", opacity: 1, offset: 0.35 },
        { transform: "scale(1.05) rotate(-10deg)", opacity: 1, offset: 0.5 },
        { transform: "scale(1) rotate(-12deg)", opacity: 1, offset: 0.8 },
        { transform: "scale(1.3) rotate(-16deg)", opacity: 0 },
      ], { duration: 1500, easing: "ease-out" });
      animate(figure.current, [
        { transform: "translate(0,0)" },
        { transform: "translate(-4px,2px) rotate(-0.6deg)" },
        { transform: "translate(4px,-2px) rotate(0.6deg)" },
        { transform: "translate(-3px,1px)" },
        { transform: "translate(2px,-1px)" },
        { transform: "translate(0,0)" },
      ], { duration: 420, easing: "ease-out" });
    };
    // L'état suivi est déjà stabilisé ; ce court délai évite juste qu'un
    // changement de défaut principal ne fasse clignoter les effets.
    const updateLevel = (now, level, issue) => {
      const key = `${level}|${issue ?? ""}`;
      if (key !== pendKey) {
        pendKey = key;
        pendAt = now;
      }
      const prev = levelRef.current.level;
      if (key !== curKey && now - pendAt > LEVEL_DEBOUNCE_MS) {
        curKey = key;
        levelRef.current = { level, issue };
        setDisplay(levelRef.current);
        if (level === "bad") {
          pop(issue, now);
          sp.jolt.u = 9;
        } else if (level === "warn") sp.jolt.u = 4;
        else if (level === "good" && (prev === "warn" || prev === "bad")) sp.hop.u = 6;
        animate(caption.current, [
          { transform: "scale(0.6) rotate(-6deg)" },
          { transform: "scale(1.12) rotate(2deg)", offset: 0.55 },
          { transform: "scale(1) rotate(0deg)" },
        ], { duration: 380, easing: "ease-out" });
      } else if (prev === "bad" && now - lastPop > ONO_REPEAT_MS) {
        pop(levelRef.current.issue, now);
        sp.jolt.u = 6;
      }
    };

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const live = activeRef.current;
      // Au repos, quelques images par seconde suffisent pour respirer et cligner.
      if (!live && now - lastDraw < IDLE_FRAME_MS) return;
      lastDraw = now;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const r = live ? mascotTargets(sample.current, true) : IDLE_TARGETS;
      if (r.level !== "good") goodSince = now;
      updateLevel(now, r.level, r.issue);
      const L = levelRef.current.level;
      const ex = EXAGGERATION[L];
      const [k, c] = SPRING;
      spring(sp.f, clamp((r.forward * ex) / 2, 0, 1.7), k, c, dt);
      spring(sp.s, clamp((r.slouch * ex) / 2, 0, 1.8), k, c, dt);
      spring(sp.ht, clamp(r.headTilt * ex, -70, 70), k, c, dt);
      spring(sp.hs, clamp(r.headShift * ex * 0.4, -25, 25), k, c, dt);
      spring(sp.st, clamp(r.shoulderTilt * ex, -45, 45), k, c, dt);
      spring(sp.tr, clamp(r.torsoRoll * ex * 0.6, -25, 25), k, c, dt);
      spring(sp.sev, SEVERITY[L], 60, 15, dt);
      spring(sp.good, L === "good" ? 1 : 0, 60, 15, dt);
      spring(sp.warn, L === "warn" ? 1 : 0, 80, 16, dt);
      spring(sp.bad, L === "bad" ? 1 : 0, 80, 16, dt);
      spring(sp.pop, L === "bad" ? 1 : 0, 260, 7, dt);
      spring(sp.star, L === "good" ? 1 : 0, 30, 10, dt);
      spring(sp.jolt, 0, 170, 7, dt);
      spring(sp.hop, 0, 90, 7, dt);
      spring(sp.shade, L === "good" && now - goodSince > SHADES_AFTER_MS ? 1 : 0, 140, 9, dt);
      draw(now, levelRef.current.issue);
    };

    const draw = (now, issue) => {
      const F = sp.f.v, S = sp.s.v, HT = sp.ht.v, HS = sp.hs.v, ST = sp.st.v, TR = sp.tr.v;
      const SEV = sp.sev.v, GOOD = sp.good.v, WARN = sp.warn.v, BAD = sp.bad.v;
      const J = sp.jolt.v, HOP = sp.hop.v, SH = clamp(sp.shade.v, 0, 1.2);
      const POP = Math.max(0, sp.pop.v);
      const rand = () => (reduced ? 0 : Math.random() - 0.5);
      const jit = reduced ? 0 : clamp(BAD, 0, 1) * (0.6 + 0.4 * clamp(SEV, 0, 1));
      const jx = rand() * 5 * jit, jy = rand() * 3 * jit;
      const bob = reduced ? 0 : Math.sin(t * 2.2) * 1.4 * (1 - jit);
      if (now > blinkAt) {
        blinkStart = now;
        blinkAt = now + 2200 + Math.random() * 2600;
      }
      const bp = (now - blinkStart) / 150;
      const blink = bp >= 0 && bp < 1 ? 1 - Math.sin(Math.PI * bp) * 0.9 : 1;
      const droop = SEV * 60 + jit * 20;
      const wob = Math.sin(t * 18) * 10 * jit + (reduced ? 0 : Math.sin(t * 3) * 3 * GOOD);
      const neckCol = mix(FUR, "#ef8a76", (F - 0.3) / 0.9);
      const flick = Math.sin(t * 30) > -0.3 ? 1 : 0.15;
      const sqx = 1 + J * 0.18 - HOP * 0.05, sqy = 1 - J * 0.18 + HOP * 0.08, hopY = -HOP * 34;
      const shadowK = clamp(1 - Math.abs(HOP) * 0.7, 0.5, 1);
      const eyeOK = clamp(1 - WARN - BAD, 0, 1);
      const mouth = (x0, x1, y0, tiltY) => {
        let d = `M${x0} ${y0}`;
        for (let i = 1; i <= 8; i++) {
          const x = x0 + ((x1 - x0) * i) / 8;
          const y = y0 + (tiltY * i) / 8 + GOOD * 6 * Math.sin((Math.PI * i) / 8) +
            WARN * 2.6 * Math.sin((i * Math.PI) / 2 + t * 12);
          d += ` L${x.toFixed(1)} ${y.toFixed(2)}`;
        }
        return d;
      };
      const openSy = 0.3 + 0.7 * BAD + Math.sin(t * 22) * 0.18 * BAD;
      const bolts = BAD * flick;

      if (viewRef.current === "face") {
        set("face-shadow", "rx", 62 * shadowK);
        set("face-all", "transform", `translate(${jx} ${jy + bob * 0.5 + hopY}) translate(100 240) scale(${sqx} ${sqy}) translate(-100 -240)`);
        const sy = 1 - S * 0.14, sx = 1 + S * 0.12;
        set("face-body", "transform", `translate(100 230) rotate(${ST * 0.3 + TR}) scale(${sx} ${sy}) translate(-100 -230)`);
        set("face-shoulders", "transform", `translate(0 ${S * 9}) rotate(${ST} 100 152)`);
        const headX = clamp(ST * 0.6 + HT * 0.3 + HS + TR * 1.6, -24, 24);
        const headY = Math.min(50, F * 30 + S * 6 + 78 * (1 - sy));
        const neckBottom = 230 - 78 * sy + S * 9 + 8, neckTop = 118 + headY;
        set("face-neck", "y", neckTop);
        set("face-neck", "height", Math.max(4, neckBottom - neckTop));
        set("face-neck", "transform", `translate(${headX * 0.75} 0)`);
        set("face-neck", "fill", neckCol);
        set("face-head", "transform", `translate(${headX} ${headY}) rotate(${HT} 100 122) translate(100 122) scale(${1 + F * 0.12}) translate(-100 -122)`);
        set("face-earL", "transform", `rotate(${-8 - droop + wob + GOOD * Math.sin(t * 9) * 4} 90 58)`);
        set("face-earR", "transform", `rotate(${8 + droop - wob - GOOD * Math.sin(t * 9 + 1) * 4} 110 58)`);
        set("face-eyesOK", "opacity", eyeOK);
        set("face-eyesOK", "transform", `translate(0 80) scale(1 ${blink}) translate(0 -80)`);
        set("face-eyesWarn", "opacity", clamp(WARN, 0, 1));
        set("face-eyesPop", "opacity", clamp(BAD * 3, 0, 1));
        set("face-eyesPop", "transform", `translate(100 76) scale(${0.2 + POP * 1.05}) translate(-100 -76)`);
        set("face-pupL", "cx", 86 + rand() * 4 * BAD);
        set("face-pupL", "cy", 76 + rand() * 4 * BAD);
        set("face-pupR", "cx", 114 + rand() * 4 * BAD);
        set("face-pupR", "cy", 76 + rand() * 4 * BAD);
        set("face-shades", "opacity", clamp(SH * 4, 0, 1));
        set("face-shades", "transform", `translate(0 ${-(1 - SH) * 80})`);
        set("face-mouth", "opacity", clamp(1 - BAD * 2, 0, 1));
        set("face-mouth", "d", mouth(92, 108, 113, 0));
        set("face-mouthOpen", "opacity", clamp(BAD * 2, 0, 1));
        set("face-mouthOpen", "transform", `translate(100 110) scale(${0.8 + BAD * 0.4} ${openSy}) translate(-100 -110)`);
        set("face-bolts", "opacity", issue === "tilt" ? 0 : bolts);
        const hu = sp.ht.u;
        set("face-whoosh", "opacity", clamp((Math.abs(hu) - 40) / 160, 0, 1));
        set("face-whoosh", "transform", hu > 0 ? "translate(36 62)" : "translate(146 62)");
      } else {
        const H = { x: 72, y: 196 }, Sp = { x: 80 + S * 26, y: 150 + S * 16 };
        const C = { x: (H.x + Sp.x) / 2 - S * 64, y: (H.y + Sp.y) / 2 - S * 4 };
        set("pr-shadow", "rx", 60 * shadowK);
        set("pr-all", "transform", `translate(${jx - F * 30 - S * 6} ${jy + bob * 0.5 + hopY}) translate(80 240) scale(${sqx} ${sqy}) translate(-80 -240)`);
        const bd = `M${H.x} ${H.y} Q${C.x} ${C.y} ${Sp.x} ${Sp.y}`;
        set("pr-body", "d", bd);
        set("pr-bodyO", "d", bd);
        set("pr-belly", "d", `M${H.x + 13} ${H.y + 4} Q${C.x + 18} ${C.y + 4} ${Sp.x + 12} ${Sp.y + 10}`);
        const vcol = mix("#8fa39a", "#e0604f", S / 1.1);
        let apex = null;
        for (let i = 0; i < 7; i++) {
          const u = 0.12 + i * 0.13, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, d = u * u;
          const P = { x: a * H.x + b * C.x + d * Sp.x, y: a * H.y + b * C.y + d * Sp.y };
          const T = { x: 2 * (1 - u) * (C.x - H.x) + 2 * u * (Sp.x - C.x), y: 2 * (1 - u) * (C.y - H.y) + 2 * u * (Sp.y - C.y) };
          const len = Math.hypot(T.x, T.y) || 1;
          const q = { x: P.x + (T.y / len) * 23, y: P.y + (-T.x / len) * 23 };
          if (i === 3) apex = { x: P.x + (T.y / len) * 40, y: P.y + (-T.x / len) * 40 };
          const shake = BAD * rand() * 2;
          set(`pr-v${i}`, "cx", q.x + shake);
          set(`pr-v${i}`, "cy", q.y + shake);
          set(`pr-v${i}`, "fill", vcol);
        }
        set("pr-spine", "opacity", clamp((S - 0.15) * 2, 0, 1));
        set("pr-bolts", "transform", `translate(${apex.x} ${apex.y})`);
        set("pr-bolts", "opacity", bolts * (issue === "slouch" ? 1 : clamp(S - 0.8, 0, 1)));
        const N0 = { x: Sp.x + 4, y: Sp.y - 18 }, Hd = { x: N0.x + 8 + F * 52, y: N0.y - 20 + F * 22 };
        const nd = `M${N0.x} ${N0.y} Q${(N0.x + Hd.x) / 2 - 2} ${(N0.y + Hd.y) / 2 - 6 - F * 8} ${Hd.x} ${Hd.y}`;
        set("pr-neck", "d", nd);
        set("pr-neckO", "d", nd);
        set("pr-neck", "stroke", neckCol);
        set("pr-arm", "cx", Sp.x + 12);
        set("pr-arm", "cy", Sp.y + 22);
        set("pr-arm", "transform", `rotate(${S * 24 + Math.sin(t * 20) * 8 * jit} ${Sp.x + 12} ${Sp.y + 8})`);
        const pitch = F * 24 + S * 6 - GOOD * 4 + (reduced ? 0 : Math.sin(t * 2));
        set("pr-head", "transform", `translate(${Hd.x} ${Hd.y}) rotate(${pitch}) scale(${1 + POP * 0.06})`);
        set("pr-earF", "transform", `rotate(${-12 - droop * 1.1 + wob} 2 -30)`);
        set("pr-earB", "transform", `rotate(${-22 - droop * 1.1 - wob * 0.5} -4 -30)`);
        set("pr-eyeOK", "opacity", eyeOK);
        set("pr-eyeOK", "transform", `translate(0 -32) scale(1 ${blink}) translate(0 32)`);
        set("pr-eyeWarn", "opacity", clamp(WARN, 0, 1));
        set("pr-eyePop", "opacity", clamp(BAD * 3, 0, 1));
        set("pr-eyePop", "transform", `translate(16 -36) scale(${0.2 + POP * 1.05}) translate(-16 36)`);
        set("pr-pup", "cx", 20 + rand() * 4 * BAD);
        set("pr-pup", "cy", -36 + rand() * 4 * BAD);
        set("pr-shades", "opacity", clamp(SH * 4, 0, 1));
        set("pr-shades", "transform", `translate(0 ${-(1 - SH) * 80})`);
        set("pr-mouth", "opacity", clamp(1 - BAD * 2, 0, 1));
        set("pr-mouth", "d", mouth(33, 44, -4, -1));
        set("pr-mouthOpen", "opacity", clamp(BAD * 2, 0, 1));
        set("pr-mouthOpen", "transform", `translate(39 -6) scale(${0.8 + BAD * 0.4} ${openSy}) translate(-39 6)`);
        const fu = sp.f.u;
        set("pr-whoosh", "opacity", clamp((Math.abs(fu) - 1) / 4, 0, 1));
        set("pr-whoosh", "transform", `translate(${Hd.x - 58} ${Hd.y - 44})`);
        const wag = reduced ? 0 : Math.sin(t * (2 + GOOD * 9)) * (3 + GOOD * 8);
        const td = `M${H.x - 26} ${H.y + 4} Q${H.x - 46} ${H.y + 8} ${H.x - 42 + wag} ${H.y + 30}`;
        set("pr-tail", "d", td);
        set("pr-tailO", "d", td);
        set("pr-tuft", "cx", H.x - 42 + wag);
        set("pr-tuft", "cy", H.y + 32);
      }

      // Effets communs aux deux vues.
      set("sweat", "opacity", clamp((SEV - 0.3) * 3, 0, 1));
      [1, -1, 1, -1].forEach((dir, i) => {
        const ph = (t * (1.3 + BAD * 0.9) + i * 0.27) % 1;
        set(`drop${i + 1}`, "transform", `translate(${dir * ph * 16 * (1 + BAD)} ${ph * ph * 28 - ph * 8}) scale(${1 + BAD * 0.3 - ph * 0.3})`);
        set(`drop${i + 1}`, "opacity", 1 - ph);
      });
      set("steam", "opacity", clamp(BAD, 0, 1));
      [0, 1, 2].forEach((i) => {
        const ph = (t * 1.8 + i / 3) % 1;
        set(`puff${i + 1}`, "transform", `translate(${ph * 10} ${-ph * 36}) scale(${0.35 + ph * 0.9})`);
        set(`puff${i + 1}`, "opacity", 1 - ph * ph);
      });
      set("orbit", "opacity", clamp(BAD * 1.5, 0, 1));
      [0, 1, 2].forEach((i) => {
        const a = t * 6 + i * 2.094;
        set(`orb${i + 1}`, "transform", `translate(${Math.cos(a) * 34} ${Math.sin(a) * 9}) scale(${0.7 + 0.35 * Math.sin(a)}) rotate(${a * 40})`);
      });
      set("stars", "opacity", clamp(sp.star.v, 0, 1));
      [1, 2, 3].forEach((i) =>
        set(`star${i}`, "transform", `scale(${0.4 + 0.7 * Math.abs(Math.sin(t * 3 + i * 1.7))}) rotate(${t * 70 + i * 30})`),
      );
      figure.current.style.setProperty("--mascot-alarm", (clamp(BAD, 0, 1) * 0.55).toFixed(3));
    };

    let raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible, sample]);

  const { level, issue } = display;
  const speech = mascotSpeech(level, issue, active);
  return (
    <figure
      ref={figure}
      className={`mascot ${level === "idle" ? "resting" : "tracked"}`}
      data-mood={MOOD[level]}
      data-level={level}
      title="Représentation exagérée de votre posture"
    >
      <div className="mascot-alarm" aria-hidden="true" />
      <svg
        ref={svg}
        viewBox={expanded ? VIEWBOX.expanded : VIEWBOX.compact}
        role="img"
        aria-label={`Petit âne : ${speech}`}
      >
        <FaceView shown={view === "face"} />
        <ProfileView shown={view === "profile"} />
        <g data-part="ono-pos">
          <g ref={ono} className="mascot-ono">
            <g transform="scale(0.5) translate(-82 -61)">
              <polygon points={BURST} fill={INK} transform="translate(4 4)" />
              <polygon points={BURST} fill="#fff27a" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
              <text x="82" y="74" textAnchor="middle">AÏE !</text>
            </g>
          </g>
        </g>
      </svg>
      <div className="mascot-views" aria-label="Vue de la mascotte">
        <button type="button" aria-pressed={view === "face"} onClick={() => setView("face")}>
          Face
        </button>
        <button type="button" aria-pressed={view === "profile"} onClick={() => setView("profile")}>
          Profil
        </button>
      </div>
      <figcaption ref={caption} className={level === "bad" ? "shout" : undefined}>
        {speech}
      </figcaption>
    </figure>
  );
}
