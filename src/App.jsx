import { useState, useRef, useCallback, useEffect } from "react";
const DEEPGRAM_API = import.meta.env.VITE_DEEPGRAM_API;
// ─── Drug / option lists ──────────────────────────────────────────────────────
const DRUG_LIST = [
  "Timolol XE",
  "Timolol 0.5%",
  "Xalatan",
  "Lumigan",
  "Lumigan PF",
  "Travatan",
  "Xalacom",
  "DuoTrav",
  "Ganfort",
  "Ganfort PF",
  "Azopt",
  "Cosopt",
  "Azarga",
  "Trusopt",
  "Alphagan",
  "Alphagan P",
  "Simbrinza",
  "Combigan",
  "Pilocarpine 1%",
  "Pilocarpine 2%",
  "Pilocarpine 4%",
  "Iopidine 0.5%",
  "Betoptic 0.5%",
  "Diamox",
  "FML",
  "Maxidex",
  "Prednefrin Forte",
  "Acular",
  "Ilevro",
  "G. Chlorsig",
  "Oc. Chlorsig",
  "Oc. Hycor 1%",
  "Doxycycline",
  "G. Ofloxacin",
  "G. Ciprofloxacin",
  "G. Tobrex",
  "Oc. Tobrex",
  "PAA Eye Gel 10g",
  "Poly-Tears",
  "Hylo Fresh",
  "Hylo Forte",
  "Cationorm",
  "Nova Tears",
  "Systane",
  "Systane UD",
  "Patanol",
  "Mitomycin C 0.2 mg/ml",
  "Mitomycin C 0.4 mg/ml",
];
const EYE_OPTIONS = ["Right eye", "Left eye", "Both eyes"];
const FREQ_OPTIONS = ["daily", "bd", "tds", "qid", "6x/day", "mane", "nocte"];
const REPEAT_OPTIONS = ["No repeats", "Rpt x1", "Rpt x2", "Rpt x5"];
const DURATION_OPTIONS = [
  "For 3 days",
  "For 5 days",
  "For 1 week",
  "For 2 weeks",
  "For 4 weeks",
];
const QUICK_EYE = [
  { label: "R", value: "Right eye" },
  { label: "L", value: "Left eye" },
  { label: "B", value: "Both eyes" },
];
const QUICK_FREQ = ["1", "2", "3", "4", "6", "m", "n"];
const QUICK_REPEAT = ["0", "1", "2", "5"];
const FREQ_MAP = {
  1: "daily",
  2: "bd",
  3: "tds",
  4: "qid",
  6: "6x/day",
  m: "mane",
  n: "nocte",
};
const REPEAT_MAP = { 0: "No repeats", 1: "Rpt x1", 2: "Rpt x2", 5: "Rpt x5" };

const BLUE = "rgb(59,130,246)";
const BLUE_DARK = "rgb(37,99,235)";
const BLUE_BG = "rgb(239,246,255)";
const BLUE_BORDER = "rgb(191,219,254)";

// ─── Fuzzy matching ───────────────────────────────────────────────────────────
function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
  return dp[a.length][b.length];
}
function fuzzyMatch(word, candidates, threshold = 0.55) {
  const w = word.toLowerCase().replace(/[^a-z0-9.%]/g, "");
  let best = null,
    bestScore = -1;
  for (const c of candidates) {
    const cn = c.toLowerCase().replace(/[^a-z0-9.%]/g, "");
    if (!cn.length) continue;
    const score = 1 - levenshtein(w, cn) / Math.max(w.length, cn.length);
    const final = Math.min(1, score + (cn.startsWith(w) ? 0.2 : 0));
    if (final > bestScore) {
      bestScore = final;
      best = c;
    }
  }
  return {
    hit: bestScore >= threshold ? best : null,
    score: bestScore >= threshold ? bestScore : 0,
  };
}
function applyCustomDictionary(text) {
  const tokens = text.split(/\s+/);
  const out = [];
  let i = 0;
  const PROTECTED = [
    "right",
    "left",
    "both",
    "eye",
    "eyes",
    "bd",
    "tds",
    "qid",
    "daily",
    "mane",
    "nocte",
  ];
  const getBestMatch = (startIdx) => {
    let bestMatch = null,
      bestLen = 0,
      maxScore = -1;
    for (let len = 1; len <= Math.min(4, tokens.length - startIdx); len++) {
      const slice = tokens.slice(startIdx, startIdx + len);
      const phrase = slice.join(" ");
      const { hit, score } = fuzzyMatch(
        phrase,
        DRUG_LIST,
        len > 1 ? 0.6 : 0.55,
      );
      if (hit) {
        if (len > 1) {
          const extra = slice.slice(1).map((w) => w.toLowerCase());
          if (extra.some((w) => PROTECTED.includes(w))) continue;
        }
        if (score > maxScore || (score === maxScore && len < bestLen)) {
          maxScore = score;
          bestMatch = hit;
          bestLen = len;
        }
      }
    }
    return { hit: bestMatch, len: bestLen, score: maxScore };
  };
  while (i < tokens.length) {
    const cur = getBestMatch(i);
    if (cur.hit) {
      let skip = false;
      if (i + 1 < tokens.length) {
        const nxt = getBestMatch(i + 1);
        if (
          nxt.hit &&
          (nxt.score > cur.score ||
            (nxt.score === cur.score && nxt.len < cur.len))
        )
          skip = true;
      }
      if (skip) {
        out.push(tokens[i]);
        i++;
      } else {
        out.push(cur.hit);
        i += cur.len;
      }
    } else {
      out.push(tokens[i]);
      i++;
    }
  }
  return out.join(" ");
}

// ─── Prescription parser ──────────────────────────────────────────────────────
function parseEye(seg) {
  const t = seg.toLowerCase();
  if (/\bboth\s*(eye[s]?|i)?\b/.test(t)) return "Both eyes";
  if (/\bright\s*(eye[s]?|i)?\b/.test(t)) return "Right eye";
  if (/\bleft\s*(eye[s]?|i)?\b/.test(t)) return "Left eye";
  return "";
}
function parseTranscript(text) {
  const lower = text.toLowerCase();
  const mentions = [];
  DRUG_LIST.forEach((drug) => {
    const idx = lower.indexOf(drug.toLowerCase());
    if (idx !== -1) mentions.push({ drug, idx, len: drug.length });
  });
  const deduped = mentions.filter(
    (m) =>
      !mentions.some(
        (o) =>
          o !== m &&
          o.len > m.len &&
          o.idx <= m.idx &&
          o.idx + o.len >= m.idx + m.len,
      ),
  );
  deduped.sort((a, b) => a.idx - b.idx);
  if (!deduped.length) return [];
  return deduped.slice(0, 3).map((m, d) => {
    const end = d < deduped.length - 1 ? deduped[d + 1].idx : text.length;
    const seg = text.slice(m.idx, end).toLowerCase();
    const eye = parseEye(seg);
    let frequency = "";
    if (seg.includes("night")) frequency = "nocte";
    else if (seg.includes("morning")) frequency = "mane";
    else if (/6\s*x\b|six\s+times?\s*(a\s+)?day/.test(seg))
      frequency = "6x/day";
    else if (/\bqid\b|four\s+times/.test(seg)) frequency = "qid";
    else if (/\btds\b|three\s+times/.test(seg)) frequency = "tds";
    else if (/\bbd\b|twice\b|two\s+times/.test(seg)) frequency = "bd";
    else if (/\bdaily\b|\bonce\s+a\s+day\b|\bonce\s+daily\b/.test(seg))
      frequency = "daily";
    let repeats = "";
    if (/no\s+repeat|no\s+rpt/.test(seg)) repeats = "No repeats";
    else if (
      /(rpt\s*x?\s*5\b|repeat\s*x?\s*5\b|repeat\s+5\b|repeat\s+five\b|five\s+repeat)/.test(
        seg,
      )
    )
      repeats = "Rpt x5";
    else if (
      /(rpt\s*x?\s*2\b|repeat\s*x?\s*2\b|repeat\s+2\b|repeat\s+two\b|two\s+repeat|repeat\s+twice\b)/.test(
        seg,
      )
    )
      repeats = "Rpt x2";
    else if (
      /(rpt\s*x?\s*1\b|repeat\s*x?\s*1\b|repeat\s+1\b|repeat\s+one\b|one\s+repeat|repeat\s+once\b)/.test(
        seg,
      )
    )
      repeats = "Rpt x1";
    let duration = "";
    if (/\b4\s+weeks?\b|four\s+weeks?/.test(seg)) duration = "For 4 weeks";
    else if (/\b2\s+weeks?\b|two\s+weeks?/.test(seg)) duration = "For 2 weeks";
    else if (/\b1\s+week\b|one\s+week/.test(seg)) duration = "For 1 week";
    else if (/\b5\s+days?\b|five\s+days?/.test(seg)) duration = "For 5 days";
    else if (/\b3\s+days?\b|three\s+days?/.test(seg)) duration = "For 3 days";
    return { drug: m.drug, eye, frequency, repeats, duration };
  });
}

// ─── Sub-components ───────────────────────────────────────────────────────────
function SearchDropdown({ placeholder, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef();
  useEffect(() => {
    const h = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const filtered = options.filter((o) =>
    o.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <input
        style={{
          width: "100%",
          boxSizing: "border-box",
          border: "1.5px solid",
          borderColor: open ? BLUE : value ? BLUE : "#d1d5db",
          borderRadius: 4,
          padding: "7px 10px",
          fontSize: 12,
          color: "#1e3a5f",
          outline: "none",
          background: value ? BLUE_BG : "#fafafa",
          fontFamily: "'Outfit',sans-serif",
          transition: "all 0.15s",
        }}
        placeholder={placeholder}
        value={value || query}
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          onChange("");
        }}
      />
      {open && filtered.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            zIndex: 999,
            background: "#fff",
            border: `1.5px solid ${BLUE_BORDER}`,
            borderRadius: 4,
            boxShadow: "0 8px 24px rgba(59,130,246,0.12)",
            maxHeight: 180,
            overflowY: "auto",
          }}
        >
          {filtered.map((o) => (
            <div
              key={o}
              onMouseDown={() => {
                onChange(o);
                setQuery("");
                setOpen(false);
              }}
              style={{
                padding: "7px 12px",
                fontSize: 12,
                cursor: "pointer",
                color: "#1e3a5f",
                background: o === value ? BLUE_BG : "transparent",
                borderBottom: "1px solid #f3f4f6",
                fontFamily: "'Outfit',sans-serif",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = BLUE_BG)}
              onMouseLeave={(e) =>
                (e.currentTarget.style.background =
                  o === value ? BLUE_BG : "transparent")
              }
            >
              {o}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Pill({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "3px 10px",
        borderRadius: 4,
        border: "1.5px solid",
        borderColor: active ? BLUE : "#d1d5db",
        background: active ? BLUE : "#fff",
        color: active ? "#fff" : "#6b7280",
        fontSize: 11,
        cursor: "pointer",
        fontWeight: active ? 700 : 500,
        transition: "all 0.15s",
        fontFamily: "'Outfit',sans-serif",
      }}
    >
      {label}
    </button>
  );
}

function Label({ children }) {
  return (
    <div
      style={{
        marginTop: 10,
        marginBottom: 4,
        fontSize: 10,
        color: "#9ca3af",
        fontWeight: 600,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        fontFamily: "'Outfit',sans-serif",
      }}
    >
      {children}
    </div>
  );
}

function DrugColumn({ idx, data, onChange, highlight }) {
  const set = (f) => (v) => onChange(idx, f, v);
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        padding: "0 10px",
        animation: highlight
          ? "popIn 0.5s cubic-bezier(0.34,1.56,0.64,1)"
          : "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          marginBottom: 8,
        }}
      >
        <div
          style={{
            width: 22,
            height: 22,
            borderRadius: "50%",
            background: BLUE,
            color: "#fff",
            fontSize: 11,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "'Outfit',sans-serif",
          }}
        >
          {idx + 1}
        </div>
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "#1e3a5f",
            fontFamily: "'Outfit',sans-serif",
          }}
        >
          Drug {idx + 1}
        </span>
      </div>
      <SearchDropdown
        placeholder="Search drug…"
        options={DRUG_LIST}
        value={data.drug}
        onChange={set("drug")}
      />
      <Label>Eye / Route</Label>
      <SearchDropdown
        placeholder="Eye…"
        options={EYE_OPTIONS}
        value={data.eye}
        onChange={set("eye")}
      />
      <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
        {QUICK_EYE.map(({ label, value }) => (
          <Pill
            key={label}
            label={label}
            active={data.eye === value}
            onClick={() => set("eye")(data.eye === value ? "" : value)}
          />
        ))}
      </div>
      <Label>Frequency</Label>
      <SearchDropdown
        placeholder="Frequency…"
        options={FREQ_OPTIONS}
        value={data.frequency}
        onChange={set("frequency")}
      />
      <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
        {QUICK_FREQ.map((k) => (
          <Pill
            key={k}
            label={k}
            active={data.frequency === FREQ_MAP[k]}
            onClick={() =>
              set("frequency")(
                data.frequency === FREQ_MAP[k] ? "" : FREQ_MAP[k],
              )
            }
          />
        ))}
      </div>
      <Label>Repeats</Label>
      <SearchDropdown
        placeholder="Repeats…"
        options={REPEAT_OPTIONS}
        value={data.repeats}
        onChange={set("repeats")}
      />
      <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
        {QUICK_REPEAT.map((k) => (
          <Pill
            key={k}
            label={k}
            active={data.repeats === REPEAT_MAP[k]}
            onClick={() =>
              set("repeats")(
                data.repeats === REPEAT_MAP[k] ? "" : REPEAT_MAP[k],
              )
            }
          />
        ))}
      </div>
      <Label>Duration</Label>
      <SearchDropdown
        placeholder="Duration…"
        options={DURATION_OPTIONS}
        value={data.duration}
        onChange={set("duration")}
      />
    </div>
  );
}

// ─── Deepgram live streaming hook ─────────────────────────────────────────────

function useDeepgramLive({ onInterim, onFinal }) {
  const mediaRecorderRef = useRef(null);
  const socketRef = useRef(null);
  const streamRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");

  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const ws = new WebSocket(
        "wss://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&punctuate=true&interim_results=true&language=en-AU",
        ["token", DEEPGRAM_API],
      );
      socketRef.current = ws;

      ws.onopen = () => {
        const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
        mediaRecorderRef.current = mr;
        mr.ondataavailable = (e) => {
          if (ws.readyState === WebSocket.OPEN && e.data.size > 0)
            ws.send(e.data);
        };
        mr.start(250);
        setRecording(true);
      };

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          const alt = msg?.channel?.alternatives?.[0];
          if (!alt) return;
          const text = alt.transcript || "";
          if (!text) return;
          if (msg.is_final) onFinal(text);
          else onInterim(text);
        } catch {}
      };

      ws.onerror = () => setError("WebSocket error. Check your API key.");
      ws.onclose = () => setRecording(false);
    } catch (e) {
      setError("Mic access denied.");
    }
  };

  const stop = () => {
    mediaRecorderRef.current?.stop();
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: "CloseStream" }));
      socketRef.current.close();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setRecording(false);
  };

  return { recording, start, stop, error };
}

// ─── App ──────────────────────────────────────────────────────────────────────
const empty = () => ({
  drug: "",
  eye: "",
  frequency: "",
  repeats: "",
  duration: "",
});

export default function App() {
  const [drugs, setDrugs] = useState([empty(), empty(), empty()]);
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [highlights, setHighlights] = useState([false, false, false]);

  const applyRx = useCallback((rxs) => {
    if (!rxs.length) return;
    const nd = [empty(), empty(), empty()],
      nh = [false, false, false];
    rxs.slice(0, 3).forEach((p, i) => {
      nd[i] = {
        drug: p.drug || "",
        eye: p.eye || "",
        frequency: p.frequency || "",
        repeats: p.repeats || "",
        duration: p.duration || "",
      };
      nh[i] = true;
    });
    setDrugs(nd);
    setHighlights(nh);
    setTimeout(() => setHighlights([false, false, false]), 900);
  }, []);

  const handleInterim = useCallback((text) => {
    setInterimText(text);
  }, []);

  const handleFinal = useCallback(
    (text) => {
      setInterimText("");
      setFinalText((prev) => {
        const updated = (prev + " " + text).trim();
        const proc = applyCustomDictionary(updated);
        const rxs = parseTranscript(proc);
        if (rxs.length) applyRx(rxs);
        return proc;
      });
    },
    [applyRx],
  );

  const { recording, start, stop, error } = useDeepgramLive({
    onInterim: handleInterim,
    onFinal: handleFinal,
  });

  const handleStart = () => {
    setFinalText("");
    setInterimText("");
    start();
  };
  const handleStop = () => stop();

  const parseManual = () => {
    if (!finalText.trim()) return;
    const p = applyCustomDictionary(finalText);
    setFinalText(p);
    const rxs = parseTranscript(p);
    if (rxs.length) applyRx(rxs);
  };

  const clearAll = () => {
    setDrugs([empty(), empty(), empty()]);
    setFinalText("");
    setInterimText("");
  };

  const updateDrug = useCallback((idx, field, val) => {
    setDrugs((prev) =>
      prev.map((d, i) => (i === idx ? { ...d, [field]: val } : d)),
    );
  }, []);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f0f7ff",
        fontFamily: "'Outfit',sans-serif",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap');
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.35}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes popIn{0%{transform:scale(0.92);opacity:0}100%{transform:scale(1);opacity:1}}
        @keyframes slideUp{from{transform:translateY(8px);opacity:0}to{transform:translateY(0);opacity:1}}
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:rgb(147,197,253);border-radius:3px}
        input,textarea{font-family:'Outfit',sans-serif}
        textarea:focus{outline:none}
      `}</style>

      <div
        style={{
          maxWidth: 960,
          margin: "0 auto",
          padding: "20px 16px",
          animation: "slideUp 0.4s ease",
        }}
      >
        {/* Voice Panel */}
        <div
          style={{
            background: "#fff",
            borderRadius: 8,
            border: `1.5px solid ${BLUE_BORDER}`,
            padding: 20,
            marginBottom: 16,
            boxShadow: "0 4px 24px rgba(59,130,246,0.07)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: BLUE,
                letterSpacing: "0.1em",
                marginBottom: 14,
                textTransform: "uppercase",
              }}
            >
              🎙 Voice Input
            </div>
            <button
              onClick={clearAll}
              style={{
                padding: "6px 14px",
                borderRadius: 4,
                border: "1.5px solid rgba(239,68,68,0.4)",
                background: "transparent",
                color: "rgb(239,68,68)",
                fontSize: 11,
                cursor: "pointer",
                fontWeight: 600,
                fontFamily: "'Outfit',sans-serif",
                letterSpacing: "0.03em",
              }}
            >
              ↺ Clear All
            </button>
          </div>

          {/* Controls row */}
          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
              marginBottom: 14,
              flexWrap: "wrap",
            }}
          >
            <button
              onClick={recording ? handleStop : handleStart}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 22px",
                borderRadius: 6,
                border: "none",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 13,
                letterSpacing: "0.02em",
                background: recording
                  ? "linear-gradient(135deg,#ef4444,#dc2626)"
                  : `linear-gradient(135deg,${BLUE},${BLUE_DARK})`,
                color: "#fff",
                boxShadow: recording
                  ? "0 0 0 4px rgba(239,68,68,0.2),0 2px 10px rgba(239,68,68,0.3)"
                  : "0 2px 10px rgba(59,130,246,0.35)",
                transition: "all 0.2s",
                fontFamily: "'Outfit',sans-serif",
              }}
            >
              {recording ? (
                <>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: "#fff",
                      animation: "pulse 1s infinite",
                      display: "inline-block",
                    }}
                  />
                  Stop Recording
                </>
              ) : (
                <>
                  <span style={{ fontSize: 15 }}>🎤</span>Start Recording
                </>
              )}
            </button>

            <button
              onClick={parseManual}
              style={{
                padding: "10px 18px",
                borderRadius: 6,
                border: `1.5px solid ${BLUE}`,
                background: BLUE_BG,
                color: BLUE,
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 12,
                fontFamily: "'Outfit',sans-serif",
              }}
            >
              ⚡ Parse Text
            </button>

            {recording && (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "#ef4444",
                    animation: "pulse 1s infinite",
                    display: "inline-block",
                  }}
                />
                <span
                  style={{ fontSize: 11, color: "#ef4444", fontWeight: 700 }}
                >
                  LIVE
                </span>
              </div>
            )}
          </div>

          {/* Live transcript display */}
          <div
            style={{
              width: "100%",
              minHeight: 80,
              border: "1.5px solid",
              borderColor: recording ? "#10b981" : BLUE_BORDER,
              borderRadius: 6,
              padding: "10px 14px",
              fontSize: 13,
              lineHeight: 1.6,
              background: recording ? "#f0fdf4" : "#fafafa",
              transition: "all 0.2s",
              wordBreak: "break-word",
              fontFamily: "'Outfit',sans-serif",
            }}
          >
            {finalText || interimText ? (
              <>
                <span style={{ color: "#1e3a5f" }}>{finalText}</span>
                {interimText && (
                  <span style={{ color: "#9ca3af", fontStyle: "italic" }}>
                    {finalText ? " " : ""}
                    {interimText}
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: "#9ca3af" }}>
                {recording
                  ? "Listening…"
                  : `Speak or type here…  Example: "Xalacom right eye bd no repeats for 4 weeks"`}
              </span>
            )}
          </div>

          {error && (
            <div
              style={{
                marginTop: 8,
                fontSize: 11,
                color: "#ef4444",
                background: "#fef2f2",
                padding: "6px 12px",
                borderRadius: 4,
              }}
            >
              ⚠️ {error}
            </div>
          )}
        </div>

        {/* Prescription form */}
        <div
          style={{
            background: "#fff",
            borderRadius: 8,
            border: `1.5px solid ${BLUE_BORDER}`,
            padding: 20,
            boxShadow: "0 4px 24px rgba(59,130,246,0.07)",
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: BLUE,
              letterSpacing: "0.1em",
              marginBottom: 16,
              textTransform: "uppercase",
            }}
          >
            📋 Prescription Form
          </div>
          <div style={{ display: "flex" }}>
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                style={{
                  flex: 1,
                  borderRight: idx < 2 ? `1.5px solid ${BLUE_BORDER}` : "none",
                  paddingRight: idx < 2 ? 16 : 0,
                  paddingLeft: idx > 0 ? 16 : 0,
                }}
              >
                <DrugColumn
                  idx={idx}
                  data={drugs[idx]}
                  onChange={updateDrug}
                  highlight={highlights[idx]}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
