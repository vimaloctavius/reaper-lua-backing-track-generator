// ─── REAPER Lua Backing Track Generator Engine ─────────────────────────────
// Pure TypeScript — no LLM needed. Assembles parametric Lua from pre-built
// pattern tables and user config.

export type TrackConfig = {
  preset: string;
  key: string;
  progression: string[];   // e.g. ["C","F","G"]
  barsPerChord: number[];  // e.g. [4,3,2]
  bpm: number;
  durationMinutes: number;
  drumFeel: string;        // "bonham" | "shuffle" | "funk16" | "indie" | "rock"
  bassStyle: string;       // "melodic" | "walking" | "slap" | "simple"
  guitarDensity: string;   // "sparse" | "medium" | "dense"
  humanization: number;    // 1-10
  swingAmount: number;     // 0-100 (0=straight, 100=full swing)
};

// ─── Note name → MIDI root (C3 = 48) ───────────────────────────────────────
const NOTE_ROOTS: Record<string, number> = {
  C: 48, "C#": 49, Db: 49, D: 50, "D#": 51, Eb: 51,
  E: 52, F: 53, "F#": 54, Gb: 54, G: 55, "G#": 56,
  Ab: 56, A: 57, "A#": 58, Bb: 58, B: 59,
};

// Chord type → intervals above root
const CHORD_INTERVALS: Record<string, number[]> = {
  maj:   [0, 4, 7, 12],
  min:   [0, 3, 7, 12],
  "7":   [0, 4, 7, 10],
  maj7:  [0, 4, 7, 11],
  min7:  [0, 3, 7, 10],
  sus4:  [0, 5, 7, 12],
  dim:   [0, 3, 6, 9],
};

// Parse chord symbol like "Am", "G7", "Cmaj7", "F#m" → {root, type}
function parseChord(symbol: string): { root: string; type: string } {
  const m = symbol.match(/^([A-G][#b]?)(maj7|min7|maj|min|m7|m|7|sus4|dim|)?$/);
  if (!m) return { root: "C", type: "maj" };
  const root = m[1];
  let type = m[2] || "maj";
  if (type === "m" || type === "min") type = "min";
  if (type === "m7") type = "min7";
  return { root, type };
}

function chordMidiNotes(symbol: string): number[] {
  const { root, type } = parseChord(symbol);
  const base = NOTE_ROOTS[root] ?? 48;
  const intervals = CHORD_INTERVALS[type] ?? CHORD_INTERVALS.maj;
  return intervals.map(i => base + i);
}

function bassRoot(symbol: string): number {
  const { root } = parseChord(symbol);
  let base = NOTE_ROOTS[root] ?? 48;
  // Bass lives 2 octaves below chord root, clamped to playable range
  base -= 12;
  while (base > 48) base -= 12;
  while (base < 28) base += 12;
  return base;
}

// ─── Pattern Libraries ──────────────────────────────────────────────────────

// Drum patterns: each entry is {note, beat (float), vel, dur (beats)}
type DrumHit = { note: string; beat: number; vel: number; dur: number };

const DRUM_PATTERNS: Record<string, (swing: number, barIndex: number, barsPerRep: number) => DrumHit[]> = {
  bonham: (swing, barIdx, barsPerRep) => {
    const s = 0.5 + (swing / 100) * 0.25; // swing ratio 0.5-0.75
    const isFill = barIdx % barsPerRep === barsPerRep - 1;
    const isSectionStart = barIdx % barsPerRep === 0;
    const hits: DrumHit[] = [];
    if (isSectionStart) hits.push({ note: "CRASH", beat: 0, vel: 115, dur: 1.0 });
    for (let b = 0; b < 4; b++) {
      if (isFill && b >= 2) continue;
      hits.push({ note: "HH_CLOSED", beat: b, vel: 82, dur: 0.2 });
      hits.push({ note: "HH_CLOSED", beat: b + s, vel: 65, dur: 0.18 });
      if (b === 0) hits.push({ note: "KICK", beat: b, vel: 115, dur: 0.44 });
      if (b === 1) hits.push({ note: "KICK", beat: b + s, vel: 103, dur: 0.38 });
      if (b === 2) hits.push({ note: "KICK", beat: b, vel: 110, dur: 0.44 });
      if (b === 1) hits.push({ note: "SNARE", beat: b, vel: 108, dur: 0.5 });
      if (b === 3) hits.push({ note: "SNARE", beat: b, vel: 105, dur: 0.5 });
    }
    if (barIdx % 2 === 1 && !isFill) hits.push({ note: "HH_OPEN", beat: 3 + s, vel: 78, dur: 0.3 });
    if (isFill) {
      const toms = ["TOM_HI","TOM_HI","TOM_MID","TOM_MID","TOM_LOW","TOM_FLOOR"];
      const vels = [102, 96, 98, 92, 95, 108];
      for (let i = 0; i < 6; i++) {
        hits.push({ note: toms[i], beat: 2 + i * 0.34, vel: vels[i], dur: 0.28 });
      }
    }
    return hits;
  },
  shuffle: (swing, barIdx, barsPerRep) => {
    const s = 0.5 + (swing / 100) * 0.25;
    const isCrash = barIdx % barsPerRep === 0;
    const hits: DrumHit[] = [];
    if (isCrash) hits.push({ note: "CRASH", beat: 0, vel: 112, dur: 1.0 });
    for (let b = 0; b < 4; b++) {
      hits.push({ note: "HH_CLOSED", beat: b, vel: 80, dur: 0.2 });
      hits.push({ note: "HH_CLOSED", beat: b + s, vel: 60, dur: 0.18 });
      if (b === 0 || b === 2) hits.push({ note: "KICK", beat: b, vel: 110, dur: 0.44 });
      if (b === 1 || b === 3) hits.push({ note: "SNARE", beat: b, vel: 100, dur: 0.48 });
      // ghost snare
      hits.push({ note: "SNARE_RIM", beat: b + s, vel: 42, dur: 0.2 });
    }
    if (barIdx % 4 === 3) {
      hits.push({ note: "SNARE", beat: 3.5, vel: 88, dur: 0.2 });
      hits.push({ note: "KICK", beat: 3.75, vel: 95, dur: 0.2 });
    }
    return hits;
  },
  funk16: (swing, barIdx, barsPerRep) => {
    const s = 0.5 + (swing / 100) * 0.15;
    const isStart = barIdx % barsPerRep === 0;
    const isFill = barIdx % barsPerRep === barsPerRep - 1;
    const hits: DrumHit[] = [];
    if (isStart) hits.push({ note: "CRASH", beat: 0, vel: 110, dur: 1.0 });
    const kickBeats = [0, 0.5, 2, 2.75, 3.5];
    const snareBeats = [1, 3, 3.5];
    for (let i = 0; i < 16; i++) {
      const pos = i * 0.25;
      hits.push({ note: "HH_CLOSED", beat: pos, vel: i % 4 === 0 ? 88 : 65, dur: 0.15 });
    }
    kickBeats.forEach(b => hits.push({ note: "KICK", beat: b, vel: 105, dur: 0.38 }));
    snareBeats.forEach(b => hits.push({ note: "SNARE", beat: b, vel: b === 1 ? 108 : 95, dur: 0.44 }));
    // ghost snares
    [0.25, 0.75, 1.25, 2.25, 2.5].forEach(b =>
      hits.push({ note: "SNARE_RIM", beat: b, vel: 38, dur: 0.18 }));
    if (barIdx % 2 === 1) hits.push({ note: "HH_OPEN", beat: 1 + s, vel: 82, dur: 0.28 });
    if (isFill) {
      [2.0, 2.25, 2.5, 2.75, 3.0, 3.25, 3.5, 3.75].forEach((b, i) =>
        hits.push({ note: i < 4 ? "TOM_HI" : "TOM_MID", beat: b, vel: 88 + i * 2, dur: 0.22 }));
    }
    return hits;
  },
  indie: (swing, barIdx, barsPerRep) => {
    const isStart = barIdx % barsPerRep === 0;
    const hits: DrumHit[] = [];
    if (isStart) hits.push({ note: "CRASH", beat: 0, vel: 95, dur: 1.0 });
    for (let b = 0; b < 4; b++) {
      hits.push({ note: "HH_CLOSED", beat: b, vel: 68, dur: 0.2 });
      hits.push({ note: "HH_CLOSED", beat: b + 0.5, vel: 50, dur: 0.16 });
      if (b === 0 || b === 2) hits.push({ note: "KICK", beat: b, vel: 98, dur: 0.44 });
      if (b === 1 || b === 3) hits.push({ note: "SNARE", beat: b, vel: 88, dur: 0.48 });
    }
    if (barIdx % 4 === 2) hits.push({ note: "HH_OPEN", beat: 3.5, vel: 72, dur: 0.3 });
    return hits;
  },
  rock: (swing, barIdx, barsPerRep) => {
    const isStart = barIdx % barsPerRep === 0;
    const isFill = barIdx % barsPerRep === barsPerRep - 1;
    const hits: DrumHit[] = [];
    if (isStart) hits.push({ note: "CRASH", beat: 0, vel: 118, dur: 1.0 });
    for (let b = 0; b < 4; b++) {
      hits.push({ note: "HH_CLOSED", beat: b, vel: 85, dur: 0.2 });
      hits.push({ note: "HH_CLOSED", beat: b + 0.5, vel: 68, dur: 0.18 });
      if (b === 0 || b === 2) hits.push({ note: "KICK", beat: b, vel: 118, dur: 0.44 });
      if (b === 0) hits.push({ note: "KICK", beat: b + 0.5, vel: 88, dur: 0.3 });
      if (b === 1 || b === 3) hits.push({ note: "SNARE", beat: b, vel: 112, dur: 0.5 });
    }
    if (!isFill) hits.push({ note: "HH_OPEN", beat: 3.5, vel: 75, dur: 0.3 });
    if (isFill) {
      [2.0, 2.5, 3.0, 3.25, 3.5, 3.75].forEach((b, i) =>
        hits.push({ note: i < 3 ? "TOM_HI" : "TOM_FLOOR", beat: b, vel: 100 + i * 3, dur: 0.3 }));
    }
    return hits;
  },
};

// Bass groove patterns — offsets + intervals above root, per style
type BassStep = { offset: number; interval: number; vel: number; len: number };

const BASS_GROOVES: Record<string, BassStep[]> = {
  melodic: [
    { offset: 0.0, interval: 0,  vel: 112, len: 0.45 },
    { offset: 0.5, interval: 0,  vel: 70,  len: 0.40 },
    { offset: 1.0, interval: 7,  vel: 95,  len: 0.45 },
    { offset: 1.5, interval: 9,  vel: 75,  len: 0.40 },
    { offset: 2.0, interval: 12, vel: 105, len: 0.45 },
    { offset: 2.5, interval: 10, vel: 72,  len: 0.38 },
    { offset: 3.0, interval: 9,  vel: 88,  len: 0.40 },
    { offset: 3.5, interval: 7,  vel: 80,  len: 0.38 },
  ],
  walking: [
    { offset: 0.0, interval: 0,  vel: 110, len: 0.45 },
    { offset: 0.5, interval: 4,  vel: 75,  len: 0.40 },
    { offset: 1.0, interval: 7,  vel: 98,  len: 0.45 },
    { offset: 1.5, interval: 5,  vel: 68,  len: 0.38 },
    { offset: 2.0, interval: 9,  vel: 102, len: 0.45 },
    { offset: 2.5, interval: 7,  vel: 74,  len: 0.38 },
    { offset: 3.0, interval: 10, vel: 90,  len: 0.40 },
    { offset: 3.5, interval: 12, vel: 82,  len: 0.35 },
  ],
  slap: [
    { offset: 0.0,  interval: 0,  vel: 115, len: 0.25 },
    { offset: 0.25, interval: 12, vel: 88,  len: 0.15 },
    { offset: 0.5,  interval: 0,  vel: 45,  len: 0.12 },
    { offset: 0.75, interval: 0,  vel: 48,  len: 0.12 },
    { offset: 1.0,  interval: 7,  vel: 105, len: 0.22 },
    { offset: 1.5,  interval: 12, vel: 90,  len: 0.15 },
    { offset: 2.0,  interval: 0,  vel: 112, len: 0.25 },
    { offset: 2.5,  interval: 9,  vel: 48,  len: 0.12 },
    { offset: 2.75, interval: 10, vel: 85,  len: 0.18 },
    { offset: 3.0,  interval: -2, vel: 95,  len: 0.22 },
    { offset: 3.5,  interval: -1, vel: 88,  len: 0.18 },
  ],
  simple: [
    { offset: 0.0, interval: 0, vel: 108, len: 0.9 },
    { offset: 1.0, interval: 0, vel: 72,  len: 0.4 },
    { offset: 2.0, interval: 0, vel: 100, len: 0.9 },
    { offset: 3.0, interval: 7, vel: 78,  len: 0.4 },
  ],
};

// Guitar riff density templates (how many strums/hits per bar)
const GUITAR_RIFFS: Record<string, { offset: number; vel: number; len: number; full: boolean }[]> = {
  sparse: [
    { offset: 0.0,  vel: 100, len: 0.9,  full: true  },
    { offset: 2.0,  vel: 92,  len: 0.9,  full: true  },
    { offset: 3.5,  vel: 78,  len: 0.35, full: false },
  ],
  medium: [
    { offset: 0.0,  vel: 105, len: 0.55, full: true  },
    { offset: 0.5,  vel: 55,  len: 0.15, full: false },
    { offset: 0.75, vel: 88,  len: 0.35, full: true  },
    { offset: 1.5,  vel: 95,  len: 0.45, full: true  },
    { offset: 2.0,  vel: 100, len: 0.55, full: true  },
    { offset: 2.75, vel: 85,  len: 0.35, full: true  },
    { offset: 3.5,  vel: 90,  len: 0.40, full: true  },
  ],
  dense: [
    { offset: 0.0,  vel: 108, len: 0.45, full: true  },
    { offset: 0.5,  vel: 95,  len: 0.35, full: true  },
    { offset: 1.0,  vel: 90,  len: 0.35, full: true  },
    { offset: 1.5,  vel: 85,  len: 0.30, full: true  },
    { offset: 2.0,  vel: 105, len: 0.45, full: true  },
    { offset: 2.5,  vel: 60,  len: 0.18, full: false },
    { offset: 3.0,  vel: 92,  len: 0.35, full: true  },
    { offset: 3.5,  vel: 88,  len: 0.35, full: true  },
  ],
};

// ─── Lua Code Generation ─────────────────────────────────────────────────────

function drumNoteConst(name: string): string {
  const map: Record<string, number> = {
    KICK: 36, SNARE: 38, SNARE_RIM: 40, HH_CLOSED: 42, HH_OPEN: 46,
    CRASH: 49, RIDE: 51, TOM_HI: 48, TOM_MID: 47, TOM_LOW: 45, TOM_FLOOR: 41,
  };
  return String(map[name] ?? 36);
}

export function generateLua(config: TrackConfig): string {
  const {
    preset, key, progression, barsPerChord, bpm, durationMinutes,
    drumFeel, bassStyle, guitarDensity, humanization, swingAmount,
  } = config;

  const PPQ = 960;
  const HUMANIZE_TIMING = Math.round(humanization * 0.5);
  const HUMANIZE_VEL = Math.round(humanization * 1.0);
  const totalBarsPerRep = barsPerChord.reduce((a, b) => a + b, 0);
  const beatsPerMin = bpm;
  const totalBeats = durationMinutes * 60 / (60 / beatsPerMin);
  const totalBars = Math.ceil(totalBeats / 4);
  const totalRepeats = Math.max(1, Math.ceil(totalBars / totalBarsPerRep));
  const actualTotalBars = totalRepeats * totalBarsPerRep;

  const swingRatio = 0.5 + (swingAmount / 100) * 0.25;

  // Build drum pattern data
  const drumPatternFn = DRUM_PATTERNS[drumFeel] || DRUM_PATTERNS.bonham;

  // Build per-section data
  const sections = progression.map((chord, i) => ({
    chord,
    bars: barsPerChord[i] || 2,
    notes: chordMidiNotes(chord),
    bass: bassRoot(chord),
  }));

  // Pre-compute all drum hits for all bars
  type DrumHitResolved = { ppq: number; note: number; vel: number; endPpq: number };
  const allDrumHits: DrumHitResolved[] = [];
  for (let bar = 0; bar < actualTotalBars; bar++) {
    const repBar = bar % totalBarsPerRep;
    const hits = drumPatternFn(swingAmount, repBar, totalBarsPerRep);
    hits.forEach(h => {
      const basePpq = (bar * 4 + h.beat) * PPQ;
      const jitter = (Math.random() - 0.5) * HUMANIZE_TIMING * 2;
      const ppq = Math.max(0, Math.round(basePpq + jitter));
      const velJitter = Math.round((Math.random() - 0.5) * HUMANIZE_VEL * 2);
      const vel = Math.max(1, Math.min(127, h.vel + velJitter));
      allDrumHits.push({ ppq, note: parseInt(drumNoteConst(h.note)), vel, endPpq: ppq + Math.round(h.dur * PPQ) });
    });
  }

  // Pre-compute bass notes
  type MidiNote = { ppq: number; endPpq: number; channel: number; note: number; vel: number };
  const allBassNotes: MidiNote[] = [];
  const groove = BASS_GROOVES[bassStyle] || BASS_GROOVES.melodic;
  let currentBar = 0;
  for (let rep = 0; rep < totalRepeats; rep++) {
    for (const section of sections) {
      for (let b = 0; b < section.bars; b++) {
        const barPos = (currentBar + b) * 4;
        groove.forEach(step => {
          let note = section.bass + step.interval;
          while (note > 60) note -= 12;
          while (note < 28) note += 12;
          const basePpq = (barPos + step.offset) * PPQ;
          const jitter = (Math.random() - 0.5) * HUMANIZE_TIMING * 2;
          const ppq = Math.max(0, Math.round(basePpq + jitter));
          const velJitter = Math.round((Math.random() - 0.5) * HUMANIZE_VEL * 2);
          const vel = Math.max(1, Math.min(127, step.vel + velJitter));
          allBassNotes.push({ ppq, endPpq: ppq + Math.round(step.len * PPQ), channel: 2, note, vel });
        });
      }
      currentBar += section.bars;
    }
  }

  // Pre-compute guitar notes
  const allGuitarNotes: MidiNote[] = [];
  const riff = GUITAR_RIFFS[guitarDensity] || GUITAR_RIFFS.medium;
  currentBar = 0;
  for (let rep = 0; rep < totalRepeats; rep++) {
    for (const section of sections) {
      for (let b = 0; b < section.bars; b++) {
        const barPos = (currentBar + b) * 4;
        riff.forEach(s => {
          const pos = barPos + s.offset;
          const notesToPlay = s.full ? section.notes : section.notes.slice(-2);
          notesToPlay.forEach(note => {
            const basePpq = pos * PPQ;
            const jitter = (Math.random() - 0.5) * HUMANIZE_TIMING * 2;
            const ppq = Math.max(0, Math.round(basePpq + jitter));
            const velJitter = Math.round((Math.random() - 0.5) * HUMANIZE_VEL * 2);
            const vel = Math.max(1, Math.min(127, s.vel + velJitter));
            allGuitarNotes.push({ ppq, endPpq: ppq + Math.round(s.len * PPQ), channel: 3, note, vel });
          });
        });
      }
      currentBar += section.bars;
    }
  }

  // Serialize note arrays to Lua table strings
  const drumLua = allDrumHits
    .sort((a, b) => a.ppq - b.ppq)
    .map(h => `  {${h.ppq},${h.endPpq},${h.note},${h.vel}}`)
    .join(",\n");

  const bassLua = allBassNotes
    .sort((a, b) => a.ppq - b.ppq)
    .map(n => `  {${n.ppq},${n.endPpq},${n.note},${n.vel}}`)
    .join(",\n");

  const guitarLua = allGuitarNotes
    .sort((a, b) => a.ppq - b.ppq)
    .map(n => `  {${n.ppq},${n.endPpq},${n.note},${n.vel}}`)
    .join(",\n");

  const progStr = progression.join(" | ");
  const barsStr = barsPerChord.join("-");
  const approxMin = Math.round(actualTotalBars * 4 / bpm * 10) / 10;

  return `-- ─────────────────────────────────────────────────────────────────────────
-- REAPER Lua Script — Generated by Backing Track Generator
-- Preset   : ${preset}
-- Key/Prog : ${progStr}  (${barsStr} bars each)
-- Style    : Drums=${drumFeel}  Bass=${bassStyle}  Guitar=${guitarDensity}
-- Tempo    : ${bpm} BPM | ${totalRepeats} repeats × ${totalBarsPerRep} bars = ${actualTotalBars} bars (~${approxMin} min)
-- Humanize : timing±${HUMANIZE_TIMING}  velocity±${HUMANIZE_VEL}  swing=${Math.round(swingRatio * 100)}%
-- ─────────────────────────────────────────────────────────────────────────

local reaper = reaper
local PPQ = 960

local function CreateTrack(name)
  local idx = reaper.GetNumTracks()
  reaper.InsertTrackAtIndex(idx, true)
  local track = reaper.GetTrack(0, idx)
  reaper.GetSetMediaTrackInfo_String(track, "P_NAME", name, true)
  local totalBeats = ${actualTotalBars * 4}
  local item = reaper.CreateNewMIDIItemInProj(track, 0, totalBeats)
  reaper.SetMediaItemInfo_Value(item, "B_LOOPSRC", 0)
  return reaper.GetActiveTake(item)
end

local function InsertNotes(take, notes, channel)
  for _, n in ipairs(notes) do
    reaper.MIDI_InsertNote(take, false, false, n[1], n[2], channel, n[3], n[4], true)
  end
end

-- ─── Drum Notes (channel 1) ───────────────────────────────────────────────
local DRUM_NOTES = {
${drumLua}
}

-- ─── Bass Notes (channel 2) ───────────────────────────────────────────────
local BASS_NOTES = {
${bassLua}
}

-- ─── Guitar Notes (channel 3) ─────────────────────────────────────────────
local GUITAR_NOTES = {
${guitarLua}
}

-- ─── Main ─────────────────────────────────────────────────────────────────
local function Main()
  reaper.PreventUIRefresh(1)
  reaper.Undo_BeginBlock()

  reaper.SetCurrentBPM(0, ${bpm}, true)

  local drum_take   = CreateTrack("Drums (${drumFeel})")
  local bass_take   = CreateTrack("Bass (${bassStyle})")
  local guitar_take = CreateTrack("Guitar (${guitarDensity})")

  InsertNotes(drum_take,   DRUM_NOTES,   1)
  InsertNotes(bass_take,   BASS_NOTES,   2)
  InsertNotes(guitar_take, GUITAR_NOTES, 3)

  reaper.MIDI_Sort(drum_take)
  reaper.MIDI_Sort(bass_take)
  reaper.MIDI_Sort(guitar_take)

  reaper.Undo_EndBlock("Backing Track: ${preset} ${progStr}", -1)
  reaper.PreventUIRefresh(-1)
  reaper.UpdateArrange()

  reaper.ShowMessageBox(
    "${preset} backing track generated!\\n" ..
    "Progression: ${progStr}\\n" ..
    "${actualTotalBars} bars (~${approxMin} min) at ${bpm} BPM\\n\\n" ..
    "Tracks: Drums | Bass | Guitar",
    "Backing Track Generator", 0)
end

Main()
`;
}

// ─── Preset Definitions ──────────────────────────────────────────────────────
export type Preset = {
  id: string;
  label: string;
  description: string;
  icon: string;
  config: Partial<TrackConfig>;
};

export const PRESETS: Preset[] = [
  {
    id: "zeppelin",
    label: "Led Zeppelin",
    description: "Bonham groove · C–F–G · swung 8ths · triplet fills",
    icon: "⚡",
    config: {
      preset: "Led Zeppelin",
      key: "C",
      progression: ["C", "F", "G"],
      barsPerChord: [4, 3, 2],
      bpm: 88,
      durationMinutes: 3,
      drumFeel: "bonham",
      bassStyle: "melodic",
      guitarDensity: "medium",
      humanization: 6,
      swingAmount: 60,
    },
  },
  {
    id: "blues",
    label: "12-Bar Blues",
    description: "Shuffle feel · E7–A7–B7 · walking bass · dominant 7ths",
    icon: "🎸",
    config: {
      preset: "12-Bar Blues",
      key: "E",
      progression: ["E7", "E7", "E7", "E7", "A7", "A7", "E7", "E7", "B7", "A7", "E7", "B7"],
      barsPerChord: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      bpm: 120,
      durationMinutes: 3,
      drumFeel: "shuffle",
      bassStyle: "walking",
      guitarDensity: "medium",
      humanization: 7,
      swingAmount: 70,
    },
  },
  {
    id: "rhcp",
    label: "RHCP Funk",
    description: "Funk-rock · G–Bm–C–D · slap bass · 16th drums",
    icon: "🌶️",
    config: {
      preset: "RHCP Funk-Rock",
      key: "G",
      progression: ["G", "Bm", "C", "D"],
      barsPerChord: [2, 2, 2, 2],
      bpm: 98,
      durationMinutes: 3,
      drumFeel: "funk16",
      bassStyle: "slap",
      guitarDensity: "dense",
      humanization: 5,
      swingAmount: 20,
    },
  },
  {
    id: "boyuke",
    label: "BoyWithUke Indie",
    description: "Lo-fi indie · Em–C–G–D · brushed drums · simple bass",
    icon: "🌙",
    config: {
      preset: "BoyWithUke Indie",
      key: "E",
      progression: ["Em", "C", "G", "D"],
      barsPerChord: [2, 2, 2, 2],
      bpm: 85,
      durationMinutes: 3,
      drumFeel: "indie",
      bassStyle: "simple",
      guitarDensity: "sparse",
      humanization: 8,
      swingAmount: 10,
    },
  },
  {
    id: "rock",
    label: "Classic Rock",
    description: "Driving rock · A–D–E · kick-heavy · power chords",
    icon: "🤘",
    config: {
      preset: "Classic Rock",
      key: "A",
      progression: ["A", "D", "E"],
      barsPerChord: [4, 2, 2],
      bpm: 112,
      durationMinutes: 3,
      drumFeel: "rock",
      bassStyle: "melodic",
      guitarDensity: "dense",
      humanization: 5,
      swingAmount: 5,
    },
  },
  {
    id: "custom",
    label: "Custom",
    description: "Start from scratch · your own progression & feel",
    icon: "🎛️",
    config: {
      preset: "Custom",
      key: "C",
      progression: ["C", "Am", "F", "G"],
      barsPerChord: [2, 2, 2, 2],
      bpm: 100,
      durationMinutes: 3,
      drumFeel: "rock",
      bassStyle: "melodic",
      guitarDensity: "medium",
      humanization: 5,
      swingAmount: 30,
    },
  },
];

export const DEFAULT_CONFIG: TrackConfig = {
  preset: "Custom",
  key: "C",
  progression: ["C", "Am", "F", "G"],
  barsPerChord: [2, 2, 2, 2],
  bpm: 100,
  durationMinutes: 3,
  drumFeel: "rock",
  bassStyle: "melodic",
  guitarDensity: "medium",
  humanization: 5,
  swingAmount: 30,
};

export const KEYS = ["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"];

export const CHORD_SUFFIXES = ["", "m", "7", "maj7", "m7", "sus4", "dim"];

export const DRUM_FEELS = [
  { id: "bonham",  label: "Bonham",    desc: "Swung 8ths, massive kick, triplet fills" },
  { id: "shuffle", label: "Blues Shuffle", desc: "Classic shuffle, ghost snares, triplet feel" },
  { id: "funk16",  label: "Funk 16th", desc: "16th note density, syncopated kick, open hats" },
  { id: "indie",   label: "Indie Lo-Fi", desc: "Sparse, brushed feel, light touch" },
  { id: "rock",    label: "Classic Rock", desc: "Driving 8ths, big snare on 2 & 4" },
];

export const BASS_STYLES = [
  { id: "melodic", label: "Melodic",      desc: "Root + scale walk, chord tones" },
  { id: "walking", label: "Walking",      desc: "Jazz-influenced stepping bass" },
  { id: "slap",    label: "Slap & Pop",   desc: "Funk slap, octave pops, ghost notes" },
  { id: "simple",  label: "Root Simple",  desc: "Root note hold with minimal movement" },
];

export const GUITAR_DENSITIES = [
  { id: "sparse", label: "Sparse",  desc: "2-3 hits per bar, lots of space" },
  { id: "medium", label: "Medium",  desc: "Syncopated strums, balanced" },
  { id: "dense",  label: "Dense",   desc: "Full 8th-note drive, aggressive" },
];
