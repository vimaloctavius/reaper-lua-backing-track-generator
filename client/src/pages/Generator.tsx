import { useState, useCallback } from "react";
import {
  generateLua,
  TrackConfig,
  PRESETS,
  DEFAULT_CONFIG,
  KEYS,
  CHORD_SUFFIXES,
  DRUM_FEELS,
  BASS_STYLES,
  GUITAR_DENSITIES,
} from "@/lib/luaEngine";
import { useToast } from "@/hooks/use-toast";
import PerplexityAttribution from "@/components/PerplexityAttribution";

// ─── Chord colors for timeline ───────────────────────────────────────────────
const CHORD_COLORS = [
  "bg-amber-500",
  "bg-orange-500",
  "bg-yellow-500",
  "bg-red-500",
  "bg-rose-500",
  "bg-lime-500",
  "bg-emerald-500",
  "bg-cyan-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-fuchsia-500",
  "bg-pink-500",
];

const CHORD_COLORS_HEX = [
  "#f59e0b","#f97316","#eab308","#ef4444","#f43f5e",
  "#84cc16","#10b981","#06b6d4","#0ea5e9","#8b5cf6",
  "#d946ef","#ec4899",
];

// ─── Sub-components ──────────────────────────────────────────────────────────

function Logo() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-label="Backing Track Generator" xmlns="http://www.w3.org/2000/svg">
      {/* Guitar body */}
      <ellipse cx="18" cy="24" rx="9" ry="10" stroke="#f59e0b" strokeWidth="1.8" fill="none"/>
      {/* Soundhole */}
      <circle cx="18" cy="24" r="3.5" stroke="#f59e0b" strokeWidth="1.2" fill="none"/>
      {/* Neck */}
      <rect x="16.5" y="4" width="3" height="12" rx="1.5" fill="#f59e0b" opacity="0.85"/>
      {/* Headstock */}
      <rect x="14" y="2" width="8" height="4" rx="1.5" fill="#f59e0b"/>
      {/* Strings */}
      <line x1="15.5" y1="6" x2="15.5" y2="16" stroke="#f59e0b" strokeWidth="0.6" opacity="0.5"/>
      <line x1="18" y1="6" x2="18" y2="16" stroke="#f59e0b" strokeWidth="0.6" opacity="0.5"/>
      <line x1="20.5" y1="6" x2="20.5" y2="16" stroke="#f59e0b" strokeWidth="0.6" opacity="0.5"/>
      {/* MIDI pulse lines */}
      <line x1="2" y1="20" x2="6" y2="20" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.7"/>
      <line x1="2" y1="24" x2="5" y2="24" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.4"/>
      <line x1="30" y1="20" x2="34" y2="20" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.7"/>
      <line x1="31" y1="24" x2="34" y2="24" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" opacity="0.4"/>
    </svg>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <span className="text-xs font-semibold tracking-widest uppercase text-amber-500">{children}</span>
      <div className="flex-1 h-px bg-amber-500/20" />
    </div>
  );
}

function SelectPill({
  options, value, onChange, className = ""
}: {
  options: { id: string; label: string; desc?: string }[];
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {options.map(o => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          title={o.desc}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 ${
            value === o.id
              ? "border-amber-500 bg-amber-500/15 text-amber-400"
              : "border-white/10 bg-white/5 text-white/60 hover:border-white/25 hover:text-white/80"
          }`}
          data-testid={`pill-${o.id}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SliderRow({
  label, value, min, max, step = 1, format, onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-4">
      <span className="text-xs text-white/50 w-24 shrink-0">{label}</span>
      <input
        type="range"
        min={min} max={max} step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="flex-1"
        data-testid={`slider-${label.toLowerCase().replace(/\s/g,"-")}`}
      />
      <span className="text-xs font-mono text-amber-400 w-14 text-right">
        {format ? format(value) : value}
      </span>
    </div>
  );
}

// ─── Timeline Preview ─────────────────────────────────────────────────────────
function TimelinePreview({ config }: { config: TrackConfig }) {
  const { progression, barsPerChord, bpm, durationMinutes } = config;
  const totalBarsPerRep = barsPerChord.reduce((a, b) => a + b, 0);
  const totalBeats = durationMinutes * 60 / (60 / bpm);
  const totalBars = Math.ceil(totalBeats / 4);
  const totalRepeats = Math.max(1, Math.ceil(totalBars / totalBarsPerRep));
  const actualTotalBars = totalRepeats * totalBarsPerRep;
  const approxMin = Math.round(actualTotalBars * 4 / bpm * 10) / 10;

  // Build segment list for display (show up to 2 full reps)
  const displayReps = Math.min(totalRepeats, 2);
  const segments: { chord: string; bars: number; colorIdx: number }[] = [];
  for (let r = 0; r < displayReps; r++) {
    progression.forEach((chord, i) => {
      segments.push({ chord, bars: barsPerChord[i] || 1, colorIdx: i % CHORD_COLORS_HEX.length });
    });
  }
  const totalDisplayBars = segments.reduce((a, s) => a + s.bars, 0);

  return (
    <div className="rounded-xl border border-white/8 bg-white/3 p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold tracking-widest uppercase text-amber-500">Timeline Preview</span>
        <div className="flex items-center gap-4 text-xs text-white/40">
          <span>{totalRepeats} repeats</span>
          <span>·</span>
          <span>{actualTotalBars} bars</span>
          <span>·</span>
          <span className="text-amber-400 font-mono">~{approxMin} min</span>
        </div>
      </div>

      {/* Visual bar strip */}
      <div className="flex h-8 rounded-lg overflow-hidden gap-px mb-3">
        {segments.map((seg, i) => (
          <div
            key={i}
            className="bar-cell flex items-center justify-center text-xs font-bold text-black/70 overflow-hidden"
            style={{
              flex: seg.bars,
              backgroundColor: CHORD_COLORS_HEX[seg.colorIdx],
              opacity: i >= progression.length ? 0.55 : 1,
            }}
            title={`${seg.chord} — ${seg.bars} bar${seg.bars > 1 ? "s" : ""}`}
          >
            <span className="truncate px-1 text-[10px] font-bold text-black/80">{seg.chord}</span>
          </div>
        ))}
        {displayReps < totalRepeats && (
          <div className="flex items-center justify-center px-3 text-xs text-white/30 bg-white/5 rounded-r-lg whitespace-nowrap">
            +{totalRepeats - displayReps} more
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {progression.map((chord, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <div
              className="w-2.5 h-2.5 rounded-sm"
              style={{ backgroundColor: CHORD_COLORS_HEX[i % CHORD_COLORS_HEX.length] }}
            />
            <span className="text-xs text-white/60">{chord}</span>
            <span className="text-xs text-white/30">({barsPerChord[i] || 1}b)</span>
          </div>
        ))}
      </div>

      {/* Track breakdown */}
      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/6">
        {[
          { label: "🥁 Drums", value: DRUM_FEELS.find(d => d.id === config.drumFeel)?.label ?? config.drumFeel },
          { label: "🎸 Bass",  value: BASS_STYLES.find(b => b.id === config.bassStyle)?.label ?? config.bassStyle },
          { label: "🎵 Guitar", value: GUITAR_DENSITIES.find(g => g.id === config.guitarDensity)?.label ?? config.guitarDensity },
        ].map(item => (
          <div key={item.label} className="text-center">
            <div className="text-[10px] text-white/35 mb-0.5">{item.label}</div>
            <div className="text-xs font-medium text-white/70">{item.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Chord Progression Editor ────────────────────────────────────────────────
function ProgressionEditor({
  progression, barsPerChord, onChange
}: {
  progression: string[];
  barsPerChord: number[];
  onChange: (progression: string[], barsPerChord: number[]) => void;
}) {
  const addChord = () => {
    onChange([...progression, "C"], [...barsPerChord, 2]);
  };
  const removeChord = (i: number) => {
    if (progression.length <= 1) return;
    const p = [...progression]; p.splice(i, 1);
    const b = [...barsPerChord]; b.splice(i, 1);
    onChange(p, b);
  };
  const updateChord = (i: number, val: string) => {
    const p = [...progression]; p[i] = val;
    onChange(p, barsPerChord);
  };
  const updateBars = (i: number, val: number) => {
    const b = [...barsPerChord]; b[i] = val;
    onChange(progression, b);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2">
        {progression.map((chord, i) => {
          const { root: chordRoot, type: chordType } = (() => {
            const m = chord.match(/^([A-G][#b]?)(maj7|min7|maj|min|m7|m|7|sus4|dim)?$/);
            return { root: m?.[1] ?? "C", type: m?.[2] ?? "" };
          })();
          return (
            <div key={i} className="flex items-center gap-2">
              <div
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: CHORD_COLORS_HEX[i % CHORD_COLORS_HEX.length] }}
              />
              {/* Root note */}
              <select
                value={chordRoot}
                onChange={e => updateChord(i, e.target.value + chordType)}
                className="bg-white/5 border border-white/10 rounded-md text-xs text-white/80 px-2 py-1.5 focus:border-amber-500 focus:outline-none w-16"
                data-testid={`chord-root-${i}`}
              >
                {KEYS.map(k => <option key={k} value={k}>{k}</option>)}
              </select>
              {/* Chord type */}
              <select
                value={chordType}
                onChange={e => updateChord(i, chordRoot + e.target.value)}
                className="bg-white/5 border border-white/10 rounded-md text-xs text-white/80 px-2 py-1.5 focus:border-amber-500 focus:outline-none w-20"
                data-testid={`chord-type-${i}`}
              >
                {CHORD_SUFFIXES.map(s => (
                  <option key={s} value={s}>{s === "" ? "maj" : s}</option>
                ))}
              </select>
              {/* Bars */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => updateBars(i, Math.max(1, (barsPerChord[i] || 2) - 1))}
                  className="w-6 h-6 rounded text-white/50 hover:text-white border border-white/10 hover:border-white/25 text-xs flex items-center justify-center"
                  data-testid={`bars-minus-${i}`}
                >–</button>
                <span className="text-xs font-mono text-white/70 w-6 text-center">{barsPerChord[i] || 2}</span>
                <button
                  onClick={() => updateBars(i, Math.min(16, (barsPerChord[i] || 2) + 1))}
                  className="w-6 h-6 rounded text-white/50 hover:text-white border border-white/10 hover:border-white/25 text-xs flex items-center justify-center"
                  data-testid={`bars-plus-${i}`}
                >+</button>
                <span className="text-xs text-white/30 ml-1">bars</span>
              </div>
              {/* Remove */}
              <button
                onClick={() => removeChord(i)}
                className="ml-auto text-white/20 hover:text-red-400 text-xs transition-colors"
                data-testid={`chord-remove-${i}`}
                disabled={progression.length <= 1}
              >✕</button>
            </div>
          );
        })}
      </div>
      {progression.length < 12 && (
        <button
          onClick={addChord}
          className="text-xs text-amber-500/70 hover:text-amber-400 border border-amber-500/20 hover:border-amber-500/50 rounded-lg px-3 py-1.5 w-full transition-all"
          data-testid="add-chord"
        >
          + Add chord
        </button>
      )}
    </div>
  );
}

// ─── Main Generator Page ─────────────────────────────────────────────────────
export default function Generator() {
  const { toast } = useToast();
  const [config, setConfig] = useState<TrackConfig>({ ...DEFAULT_CONFIG });
  const [activePreset, setActivePreset] = useState("custom");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [luaScript, setLuaScript] = useState("");

  const update = useCallback(<K extends keyof TrackConfig>(key: K, value: TrackConfig[K]) => {
    setConfig(prev => ({ ...prev, [key]: value }));
    setGenerated(false);
  }, []);

  const applyPreset = (id: string) => {
    const preset = PRESETS.find(p => p.id === id);
    if (!preset) return;
    setConfig({ ...DEFAULT_CONFIG, ...preset.config });
    setActivePreset(id);
    setGenerated(false);
  };

  const handleGenerate = () => {
    setIsGenerating(true);
    // Small async tick so the UI updates before blocking work
    setTimeout(() => {
      try {
        const script = generateLua(config);
        setLuaScript(script);
        setGenerated(true);
        toast({ title: "Script ready!", description: "Click Download to save the .lua file." });
      } catch (e) {
        toast({ title: "Generation error", description: String(e), variant: "destructive" });
      } finally {
        setIsGenerating(false);
      }
    }, 60);
  };

  const handleDownload = () => {
    const script = luaScript || generateLua(config);
    const safeName = config.preset.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
    const keyStr = config.key.replace("#", "sharp").replace("b", "flat");
    const filename = `backing-${safeName}-${keyStr}-${config.bpm}bpm.lua`;
    const blob = new Blob([script], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Downloaded!", description: filename });
  };

  const totalBarsPerRep = config.barsPerChord.reduce((a, b) => a + b, 0);
  const approxMin = Math.round(config.durationMinutes * 10) / 10;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-white/6 bg-black/20 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <h1 className="text-sm font-bold text-white tracking-tight">Backing Track Generator</h1>
              <p className="text-[10px] text-white/35 tracking-wide">REAPER Lua Script Factory</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-white/30">
            <span className="font-mono">{config.bpm} BPM</span>
            <span>·</span>
            <span>{config.key}</span>
            <span>·</span>
            <span className="text-amber-400/70">~{approxMin} min</span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">

        {/* ── Preset Row ─────────────────────────────────────────────────── */}
        <section>
          <SectionLabel>Choose a vibe</SectionLabel>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {PRESETS.map(preset => (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset.id)}
                className={`preset-card rounded-xl border p-3 text-left ${
                  activePreset === preset.id
                    ? "border-amber-500 bg-amber-500/10"
                    : "border-white/8 bg-white/3 hover:border-white/20"
                }`}
                data-testid={`preset-${preset.id}`}
              >
                <div className="text-xl mb-1">{preset.icon}</div>
                <div className="text-xs font-semibold text-white/85 leading-tight">{preset.label}</div>
                <div className="text-[10px] text-white/35 mt-1 leading-snug line-clamp-2">{preset.description}</div>
              </button>
            ))}
          </div>
        </section>

        <div className="string-divider" />

        {/* ── Two Column Layout ───────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {/* LEFT — Progression & Tempo */}
          <div className="space-y-6">
            <section>
              <SectionLabel>Chord Progression</SectionLabel>
              <div className="mb-4 flex gap-3 items-center">
                <div className="flex-1">
                  <label className="text-xs text-white/40 block mb-1.5">Key</label>
                  <select
                    value={config.key}
                    onChange={e => update("key", e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-lg text-sm text-white/80 px-3 py-2 focus:border-amber-500 focus:outline-none"
                    data-testid="select-key"
                  >
                    {KEYS.map(k => <option key={k} value={k}>{k}</option>)}
                  </select>
                </div>
              </div>
              <ProgressionEditor
                progression={config.progression}
                barsPerChord={config.barsPerChord}
                onChange={(p, b) => {
                  update("progression", p);
                  setTimeout(() => update("barsPerChord", b), 0);
                  setConfig(prev => ({ ...prev, progression: p, barsPerChord: b }));
                  setGenerated(false);
                }}
              />
            </section>

            <section>
              <SectionLabel>Tempo & Duration</SectionLabel>
              <div className="space-y-4">
                <SliderRow
                  label="BPM"
                  value={config.bpm}
                  min={50} max={200} step={1}
                  onChange={v => update("bpm", v)}
                />
                <SliderRow
                  label="Duration"
                  value={config.durationMinutes}
                  min={1} max={10} step={0.5}
                  format={v => `${v} min`}
                  onChange={v => update("durationMinutes", v)}
                />
              </div>
            </section>
          </div>

          {/* RIGHT — Groove Controls */}
          <div className="space-y-6">
            <section>
              <SectionLabel>Drum Feel</SectionLabel>
              <SelectPill
                options={DRUM_FEELS}
                value={config.drumFeel}
                onChange={v => update("drumFeel", v)}
              />
            </section>

            <section>
              <SectionLabel>Bass Style</SectionLabel>
              <SelectPill
                options={BASS_STYLES}
                value={config.bassStyle}
                onChange={v => update("bassStyle", v)}
              />
            </section>

            <section>
              <SectionLabel>Guitar Density</SectionLabel>
              <SelectPill
                options={GUITAR_DENSITIES}
                value={config.guitarDensity}
                onChange={v => update("guitarDensity", v)}
              />
            </section>

            <section>
              <SectionLabel>Feel Controls</SectionLabel>
              <div className="space-y-4">
                <SliderRow
                  label="Humanize"
                  value={config.humanization}
                  min={0} max={10} step={1}
                  format={v => v === 0 ? "Off" : v === 10 ? "Wild" : `${v}/10`}
                  onChange={v => update("humanization", v)}
                />
                <SliderRow
                  label="Swing"
                  value={config.swingAmount}
                  min={0} max={100} step={5}
                  format={v => v === 0 ? "Straight" : v < 30 ? "Slight" : v < 60 ? "Medium" : v < 85 ? "Heavy" : "Full"}
                  onChange={v => update("swingAmount", v)}
                />
              </div>
            </section>
          </div>
        </div>

        <div className="string-divider" />

        {/* ── Timeline Preview ────────────────────────────────────────────── */}
        <TimelinePreview config={config} />

        {/* ── Generate + Download ─────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={handleGenerate}
            disabled={isGenerating}
            className="download-btn flex-1 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl px-6 py-3.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="btn-generate"
          >
            {isGenerating ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Generating…
              </span>
            ) : "⚡ Generate Script"}
          </button>

          <button
            onClick={handleDownload}
            disabled={!generated && luaScript === ""}
            className={`download-btn flex-1 font-bold rounded-xl px-6 py-3.5 text-sm transition-all ${
              generated
                ? "bg-green-500 hover:bg-green-400 text-black"
                : "bg-white/8 text-white/40 border border-white/10 cursor-default"
            }`}
            data-testid="btn-download"
          >
            ⬇ Download .lua
          </button>
        </div>

        {/* Script preview */}
        {generated && luaScript && (
          <div className="rounded-xl border border-white/8 bg-black/30 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/6">
              <span className="text-xs font-mono text-white/40">
                {config.preset} — {config.progression.join("–")} — {config.bpm} BPM
              </span>
              <button
                onClick={() => { navigator.clipboard.writeText(luaScript); toast({ title: "Copied to clipboard" }); }}
                className="text-xs text-amber-500/60 hover:text-amber-400 transition-colors"
                data-testid="btn-copy"
              >
                Copy
              </button>
            </div>
            <pre className="text-xs font-mono text-white/30 p-4 overflow-auto max-h-60 leading-relaxed">
              {luaScript.slice(0, 1200)}
              {luaScript.length > 1200 && "\n… (truncated — download to see full script)"}
            </pre>
          </div>
        )}

        {/* Instructions */}
        <section className="rounded-xl border border-white/6 bg-white/2 p-5 text-xs text-white/40 space-y-2">
          <div className="text-amber-500/80 font-semibold text-xs tracking-wider uppercase mb-3">How to use</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { n: "1", t: "Configure", d: "Pick a preset or dial in your own progression, tempo, and groove feel above." },
              { n: "2", t: "Generate & Download", d: "Hit Generate, then Download .lua. The file is ready instantly — no server needed." },
              { n: "3", t: "Drop into REAPER", d: "In REAPER: Actions → Load ReaScript → select the .lua file → Run. Three tracks appear instantly." },
            ].map(step => (
              <div key={step.n} className="flex gap-3">
                <div className="w-5 h-5 rounded-full border border-amber-500/40 flex items-center justify-center text-amber-500/60 shrink-0 mt-0.5 text-[10px] font-bold">
                  {step.n}
                </div>
                <div>
                  <div className="text-white/60 font-semibold mb-0.5">{step.t}</div>
                  <div>{step.d}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

      </main>

      <footer className="border-t border-white/6 mt-12 py-6 px-6 text-center">
        <PerplexityAttribution />
      </footer>
    </div>
  );
}
