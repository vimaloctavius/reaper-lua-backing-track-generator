// ─── REAPER Lua Backing Track Generator Engine ─────────────────────────────
// Pure TypeScript — no LLM needed. Assembles parametric Lua from pre-built
// pattern tables and user config.
//
// For the 5 named presets, returns the exact groove-locked Lua scripts that
// were hand-tested and approved. Custom mode uses the parametric engine.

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

// ─── Groove-Locked Preset Scripts ───────────────────────────────────────────
// These are the exact scripts that were hand-tested and user-approved.
// Returned verbatim when the matching preset is selected.

const GROOVE_LOCKED_SCRIPTS: Record<string, string> = {

  zeppelin: `-- ============================================================
--  Led Zeppelin Groove-Locked Backing Track  v2
--  REAPER Lua Script
--  C | F | G  --  180 bars @ 88 BPM  ~3 min
--  Bonham kick locked with JPJ bass on beats 1 & 3
-- ============================================================

local BPM         = 88
local PPQ         = 960
local SWING       = 0.65     -- Bonham triplet-feel swing ratio
local REPEATS     = 20
local HUMANIZE_T  = 4        -- ± ticks timing
local HUMANIZE_V  = 8        -- ± velocity

-- Channels (0-based in REAPER MIDI API)
local CH_DRUMS  = 0   -- channel 1
local CH_BASS   = 1   -- channel 2
local CH_GUITAR = 2   -- channel 3

-- Drum MIDI notes
local KICK       = 36
local SNARE      = 38
local SNARE_RIM  = 40
local HH_CLOSED  = 42
local HH_OPEN    = 46
local CRASH      = 49
local RIDE       = 51
local TOM_HI     = 48
local TOM_MID    = 47
local TOM_LOW    = 45
local TOM_FLOOR  = 41

-- Anchor kick beats (beat positions within a 4-beat bar)
local KICK_BEATS = { 0, 1.65, 2 }

-- Chord/progression definitions
-- Each entry: { root_bass, chord_notes={}, bars }
local PROGRESSION = {
  { name="C", root=48, chord={48,55,60,67}, bars=4 },
  { name="F", root=53, chord={53,60,65,72}, bars=3 },
  { name="G", root=43, chord={43,50,55,62}, bars=2 },
}
-- Total bars per repeat
local BARS_PER_REPEAT = 0
for _, c in ipairs(PROGRESSION) do
  BARS_PER_REPEAT = BARS_PER_REPEAT + c.bars
end  -- = 9

local function B(beats)
  return math.floor(beats * PPQ + 0.5)
end

local function Hv(v, range)
  return math.max(1, math.min(127, v + math.random(-range, range)))
end

local function Ht(t, range)
  return t + math.random(-range, range)
end

local function Note(take, barStart, beatOff, channel, note, vel, lenBeats)
  local pos = barStart + B(beatOff)
  pos = Ht(pos, HUMANIZE_T)
  local v   = Hv(vel, HUMANIZE_V)
  local len = B(lenBeats)
  if pos < 0 then pos = 0 end
  reaper.MIDI_InsertNote(
    take,
    false, false,
    pos,
    pos + len,
    channel,
    note,
    v,
    false
  )
end

local function CreateTrack(name, totalBars)
  local trackIdx = reaper.CountTracks(0)
  reaper.InsertTrackAtIndex(trackIdx, true)
  local track = reaper.GetTrack(0, trackIdx)
  reaper.GetSetMediaTrackInfo_String(track, "P_NAME", name, true)
  local totalBeats = totalBars * 4
  local totalSecs  = totalBeats * (60.0 / BPM)
  local item = reaper.CreateNewMIDIItemInProj(track, 0, totalSecs, false)
  local take = reaper.GetActiveTake(item)
  return take
end

local function CreateDrumPattern(take, totalBars)
  local barInRepeat = 0
  local absBar      = 0

  for rep = 0, REPEATS - 1 do
    barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      for b = 0, chord.bars - 1 do
        local globalBar = rep * BARS_PER_REPEAT + barInRepeat
        local barStart  = globalBar * B(4)
        local isLast    = (b == chord.bars - 1) and (chord == PROGRESSION[#PROGRESSION])
        local isSectionStart = (barInRepeat == 0)

        if isSectionStart and b == 0 then
          Note(take, barStart, 0, CH_DRUMS, CRASH, 100, 0.15)
        end

        Note(take, barStart, 0,    CH_DRUMS, KICK, 115, 0.18)
        Note(take, barStart, 1.65, CH_DRUMS, KICK,  90, 0.15)
        Note(take, barStart, 2,    CH_DRUMS, KICK, 110, 0.18)

        Note(take, barStart, 1, CH_DRUMS, SNARE, 118, 0.20)
        Note(take, barStart, 3, CH_DRUMS, SNARE, 115, 0.20)

        for beat = 0, 3 do
          Note(take, barStart, beat + 0,    CH_DRUMS, HH_CLOSED, 82, 0.12)
          Note(take, barStart, beat + SWING, CH_DRUMS, HH_CLOSED, 65, 0.10)
        end

        if globalBar % 2 == 1 then
          Note(take, barStart, 3 + SWING, CH_DRUMS, HH_OPEN, 78, 0.20)
        end

        if isLast then
          local tomNotes  = { TOM_HI, TOM_HI, TOM_MID, TOM_MID, TOM_LOW, TOM_FLOOR }
          local tomBeats  = { 2.5, 2.75, 3.0, 3.25, 3.5, 3.75 }
          local tomVels   = { 105, 100, 98, 95, 92, 90 }
          for i = 1, 6 do
            Note(take, barStart, tomBeats[i], CH_DRUMS, tomNotes[i], tomVels[i], 0.18)
          end
        end

        barInRepeat = barInRepeat + 1
        absBar      = absBar + 1
      end
    end
  end
end

local C_BASS_GROOVE = {
  { 0.0,  0,  115, 0.40 },
  { 0.5,  0,   68, 0.35 },
  { 0.65, 4,   78, 0.30 },
  { 1.0,  7,   92, 0.38 },
  { 1.35, 9,   72, 0.30 },
  { 1.65, 4,   80, 0.28 },
  { 2.0,  0,  112, 0.40 },
  { 2.5,  12,  88, 0.35 },
  { 2.65, 10,  70, 0.28 },
  { 3.0,  9,   85, 0.35 },
  { 3.35, 7,   75, 0.28 },
  { 3.65, 5,   80, 0.28 },
}

local F_BASS_GROOVE = {
  { 0.0,  0,  115, 0.40 },
  { 0.5,  5,   70, 0.33 },
  { 0.65, 7,   76, 0.28 },
  { 1.0,  9,   90, 0.38 },
  { 1.35, 10,  73, 0.30 },
  { 1.65, 7,   82, 0.28 },
  { 2.0,  0,  112, 0.40 },
  { 2.5,  12,  85, 0.35 },
  { 2.65, 10,  68, 0.28 },
  { 3.0,  7,   87, 0.35 },
  { 3.35, 5,   76, 0.28 },
  { 3.65, 9,   80, 0.28 },
}

local G_BASS_GROOVE = {
  { 0.0,  0,  115, 0.40 },
  { 0.5,  7,   72, 0.33 },
  { 0.65, 10,  78, 0.28 },
  { 1.0,  12,  90, 0.38 },
  { 1.35, -2,  74, 0.28 },
  { 1.65, -1,  82, 0.28 },
  { 2.0,  0,  112, 0.40 },
  { 2.5,  7,   88, 0.35 },
  { 2.65, 10,  70, 0.28 },
  { 3.0,  12,  85, 0.35 },
  { 3.35, -2,  76, 0.28 },
  { 3.65, -1,  80, 0.28 },
}

local BASS_GROOVES = {
  C = C_BASS_GROOVE,
  F = F_BASS_GROOVE,
  G = G_BASS_GROOVE,
}

local function CreateBassLine(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local groove = BASS_GROOVES[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar = rep * BARS_PER_REPEAT + barInRepeat
        local barStart  = globalBar * B(4)
        for _, step in ipairs(groove) do
          local midiNote = chord.root + step[2]
          if midiNote < 0   then midiNote = midiNote + 12 end
          if midiNote > 127 then midiNote = midiNote - 12 end
          Note(take, barStart, step[1], CH_BASS, midiNote, step[3], step[4])
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local GUITAR_PATTERNS = {
  C = {
    { 0.0,  true,  95, 0.40 },
    { 0.65, false, 78, 0.28 },
    { 1.0,  true,  88, 0.35 },
    { 1.65, false, 72, 0.25 },
    { 2.65, false, 80, 0.28 },
    { 3.0,  true,  90, 0.35 },
    { 3.65, false, 68, 0.25 },
  },
  F = {
    { 0.65, false, 76, 0.28 },
    { 1.0,  true,  87, 0.35 },
    { 1.65, false, 70, 0.25 },
    { 2.65, false, 82, 0.28 },
    { 3.0,  true,  88, 0.35 },
    { 3.35, false, 73, 0.25 },
    { 3.65, false, 78, 0.25 },
  },
  G = {
    { 0.65, false, 80, 0.28 },
    { 1.0,  true,  90, 0.35 },
    { 1.35, false, 74, 0.25 },
    { 1.65, false, 78, 0.25 },
    { 2.65, true,  85, 0.30 },
    { 3.0,  true,  92, 0.35 },
    { 3.65, false, 70, 0.25 },
  },
}

local function CreateRhythmGuitar(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for chordIdx, chord in ipairs(PROGRESSION) do
      local pattern = GUITAR_PATTERNS[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar    = rep * BARS_PER_REPEAT + barInRepeat
        local barStart     = globalBar * B(4)
        local isSectionStart = (barInRepeat == 0) and (b == 0)
        for stepIdx, step in ipairs(pattern) do
          local beatOff    = step[1]
          local useFullChord = step[2]
          local vel        = step[3]
          local lenB       = step[4]
          local shouldPlay = true
          if beatOff == 0.0 then
            shouldPlay = isSectionStart
          end
          if shouldPlay then
            local notes
            if useFullChord then
              notes = chord.chord
            else
              notes = { chord.chord[3], chord.chord[4] }
            end
            for _, n in ipairs(notes) do
              Note(take, barStart, beatOff, CH_GUITAR, n, vel, lenB)
            end
          end
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local function Main()
  math.randomseed(os.time())
  reaper.SetCurrentBPM(0, BPM, true)
  local totalBars = REPEATS * BARS_PER_REPEAT
  reaper.Undo_BeginBlock()
  local drumTake   = CreateTrack("Drums (Bonham)",   totalBars)
  local bassTake   = CreateTrack("Bass (JPJ)",        totalBars)
  local guitarTake = CreateTrack("Guitar (Page)",     totalBars)
  CreateDrumPattern(drumTake,   totalBars)
  CreateBassLine(bassTake,      totalBars)
  CreateRhythmGuitar(guitarTake, totalBars)
  reaper.MIDI_Sort(drumTake)
  reaper.MIDI_Sort(bassTake)
  reaper.MIDI_Sort(guitarTake)
  reaper.Undo_EndBlock("Led Zeppelin Groove-Locked v2", -1)
  reaper.UpdateArrange()
  reaper.ShowMessageBox(
    "Led Zeppelin Groove-Locked v2\\n" ..
    "C | F | G — 180 bars ≈ 3 min at 88 BPM\\n\\n" ..
    "Kick+bass locked on beats 1 & 3\\n" ..
    "JPJ melodic fills between kicks\\n" ..
    "Page-style riffs on backbeats",
    "Done!", 0)
end

Main()
`,

  blues: `-- ============================================================
--  12-Bar Blues Groove-Locked Backing Track  v2
--  REAPER Lua Script
--  E7 | A7 | B7  --  180 bars @ 120 BPM  ~3 min
--  Shuffle kick locked with walking bass on beats 1 & 3
-- ============================================================

local BPM        = 120
local PPQ        = 960
local SWING      = 0.67
local REPEATS    = 15
local HUMANIZE_T = 3
local HUMANIZE_V = 8

local CH_DRUMS  = 0
local CH_BASS   = 1
local CH_GUITAR = 2

local KICK      = 36
local SNARE     = 38
local SNARE_RIM = 40
local HH_CLOSED = 42
local RIDE      = 51
local CRASH     = 49

local PROGRESSION = {
  { name="E7", root=40, chord={52,56,59,62}, bars=4 },
  { name="A7", root=45, chord={57,61,64,67}, bars=2 },
  { name="E7", root=40, chord={52,56,59,62}, bars=2 },
  { name="B7", root=47, chord={59,63,66,69}, bars=1 },
  { name="A7", root=45, chord={57,61,64,67}, bars=1 },
  { name="E7", root=40, chord={52,56,59,62}, bars=1 },
  { name="B7", root=47, chord={59,63,66,69}, bars=1 },
}

local BARS_PER_REPEAT = 0
for _, c in ipairs(PROGRESSION) do
  BARS_PER_REPEAT = BARS_PER_REPEAT + c.bars
end

local function B(beats) return math.floor(beats * PPQ + 0.5) end
local function Hv(v, r) return math.max(1, math.min(127, v + math.random(-r, r))) end
local function Ht(t, r) return t + math.random(-r, r) end

local function Note(take, barStart, beatOff, ch, note, vel, lenBeats)
  local pos = Ht(barStart + B(beatOff), HUMANIZE_T)
  if pos < 0 then pos = 0 end
  reaper.MIDI_InsertNote(take, false, false,
    pos, pos + B(lenBeats), ch, note, Hv(vel, HUMANIZE_V), false)
end

local function CreateTrack(name, totalBars)
  local idx   = reaper.CountTracks(0)
  reaper.InsertTrackAtIndex(idx, true)
  local track = reaper.GetTrack(0, idx)
  reaper.GetSetMediaTrackInfo_String(track, "P_NAME", name, true)
  local totalSecs = totalBars * 4 * (60.0 / BPM)
  local item  = reaper.CreateNewMIDIItemInProj(track, 0, totalSecs, false)
  return reaper.GetActiveTake(item)
end

local function CreateDrumPattern(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      for b = 0, chord.bars - 1 do
        local globalBar  = rep * BARS_PER_REPEAT + barInRepeat
        local barStart   = globalBar * B(4)
        local isChorus   = (barInRepeat == 0) and (b == 0)
        local isTurnaround = (barInRepeat == BARS_PER_REPEAT - 1)

        if isChorus then
          Note(take, barStart, 0, CH_DRUMS, CRASH, 105, 0.15)
        end

        Note(take, barStart, 0, CH_DRUMS, KICK, 112, 0.18)
        Note(take, barStart, 2, CH_DRUMS, KICK, 108, 0.18)
        Note(take, barStart, 1, CH_DRUMS, SNARE, 105, 0.20)
        Note(take, barStart, 3, CH_DRUMS, SNARE, 102, 0.20)

        for beat = 0, 3 do
          Note(take, barStart, beat + 0,     CH_DRUMS, HH_CLOSED, 78, 0.12)
          Note(take, barStart, beat + SWING, CH_DRUMS, HH_CLOSED, 58, 0.10)
        end

        Note(take, barStart, 0 + SWING, CH_DRUMS, SNARE_RIM, 38, 0.10)
        Note(take, barStart, 2 + SWING, CH_DRUMS, SNARE_RIM, 38, 0.10)
        Note(take, barStart, 1, CH_DRUMS, RIDE, 72, 0.15)
        Note(take, barStart, 3, CH_DRUMS, RIDE, 72, 0.15)

        if isTurnaround then
          local beats = { 2.5, 2.75, 3.0, 3.25, 3.5 }
          local vels  = { 80, 88, 95, 105, 115 }
          for i = 1, 5 do
            Note(take, barStart, beats[i], CH_DRUMS, SNARE, vels[i], 0.15)
          end
          Note(take, barStart, 3.75, CH_DRUMS, KICK, 112, 0.12)
        end

        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local BASS_GROOVES = {
  E7 = {
    { 0.0,  0,  112, 0.40 },
    { 0.5,  4,   82, 0.30 },
    { 0.67, 5,   70, 0.25 },
    { 1.0,  7,   95, 0.35 },
    { 1.5,  10,  78, 0.28 },
    { 1.67, 9,   68, 0.22 },
    { 2.0,  0,  108, 0.40 },
    { 2.5,  12,  85, 0.30 },
    { 2.67, 10,  72, 0.22 },
    { 3.0,  9,   88, 0.32 },
    { 3.5,  7,   80, 0.28 },
    { 3.67, 5,   72, 0.22 },
  },
  A7 = {
    { 0.0,  0,  112, 0.40 },
    { 0.5,  4,   80, 0.30 },
    { 0.67, 7,   70, 0.25 },
    { 1.0,  7,   92, 0.35 },
    { 1.5,  10,  76, 0.28 },
    { 1.67, 9,   66, 0.22 },
    { 2.0,  0,  108, 0.40 },
    { 2.5,  12,  84, 0.30 },
    { 2.67, 10,  70, 0.22 },
    { 3.0,  9,   86, 0.32 },
    { 3.5,  7,   78, 0.28 },
    { 3.67, 5,   70, 0.22 },
  },
  B7 = {
    { 0.0,  0,  112, 0.40 },
    { 0.5,  4,   80, 0.30 },
    { 0.67, 7,   70, 0.25 },
    { 1.0,  7,   92, 0.35 },
    { 1.5,  10,  76, 0.28 },
    { 1.67, 9,   66, 0.22 },
    { 2.0,  0,  108, 0.40 },
    { 2.5,  7,   84, 0.30 },
    { 2.67, 5,   70, 0.22 },
    { 3.0,  2,   85, 0.30 },
    { 3.5,  -8,  88, 0.25 },
    { 3.67, -7,  82, 0.22 },
  },
}

local function CreateBassLine(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local groove = BASS_GROOVES[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar = rep * BARS_PER_REPEAT + barInRepeat
        local barStart  = globalBar * B(4)
        for _, step in ipairs(groove) do
          local midiNote = chord.root + step[2]
          if midiNote < 0   then midiNote = midiNote + 12 end
          if midiNote > 127 then midiNote = midiNote - 12 end
          Note(take, barStart, step[1], CH_BASS, midiNote, step[3], step[4])
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local GUITAR_PATTERNS = {
  E7 = {
    { 0.0,  true,  95, 0.50 },
    { 0.67, false, 75, 0.25 },
    { 1.0,  true,  90, 0.40 },
    { 1.67, false, 70, 0.22 },
    { 2.67, false, 78, 0.25 },
    { 3.0,  true,  88, 0.40 },
    { 3.67, false, 68, 0.22 },
  },
  A7 = {
    { 0.67, false, 74, 0.25 },
    { 1.0,  true,  88, 0.40 },
    { 1.67, false, 68, 0.22 },
    { 2.67, false, 76, 0.25 },
    { 3.0,  true,  86, 0.40 },
    { 3.67, false, 66, 0.22 },
  },
  B7 = {
    { 0.67, false, 78, 0.25 },
    { 1.0,  true,  92, 0.40 },
    { 1.67, false, 72, 0.22 },
    { 2.67, false, 80, 0.25 },
    { 3.0,  true,  90, 0.40 },
    { 3.67, false, 70, 0.22 },
  },
}

local function CreateRhythmGuitar(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local pattern = GUITAR_PATTERNS[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar     = rep * BARS_PER_REPEAT + barInRepeat
        local barStart      = globalBar * B(4)
        local isSectionStart = (barInRepeat == 0) and (b == 0)
        for _, step in ipairs(pattern) do
          local beatOff = step[1]
          local shouldPlay = true
          if beatOff == 0.0 then shouldPlay = isSectionStart end
          if shouldPlay then
            local notes = step[2] and chord.chord or { chord.chord[3], chord.chord[4] }
            for _, n in ipairs(notes) do
              Note(take, barStart, beatOff, CH_GUITAR, n, step[3], step[4])
            end
          end
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local function Main()
  math.randomseed(os.time())
  reaper.SetCurrentBPM(0, BPM, true)
  local totalBars = REPEATS * BARS_PER_REPEAT
  reaper.Undo_BeginBlock()
  local drumTake   = CreateTrack("Drums (Blues Shuffle)", totalBars)
  local bassTake   = CreateTrack("Bass (Walking Blues)",  totalBars)
  local guitarTake = CreateTrack("Guitar (Chicago Comp)", totalBars)
  CreateDrumPattern(drumTake,    totalBars)
  CreateBassLine(bassTake,       totalBars)
  CreateRhythmGuitar(guitarTake, totalBars)
  reaper.MIDI_Sort(drumTake)
  reaper.MIDI_Sort(bassTake)
  reaper.MIDI_Sort(guitarTake)
  reaper.Undo_EndBlock("12-Bar Blues Groove-Locked v2", -1)
  reaper.UpdateArrange()
  reaper.ShowMessageBox(
    "12-Bar Blues Groove-Locked v2\\n" ..
    "Key of E: E7 | A7 | B7\\n" ..
    "180 bars ~ 3 min at 120 BPM\\n\\n" ..
    "Kick+bass locked on beats 1 & 3\\n" ..
    "Shuffle walking bass in the pocket\\n" ..
    "Chicago rhythm guitar comping",
    "Done!", 0)
end

Main()
`,

  rhcp: `-- ─────────────────────────────────────────────────────────────────────────────
-- REAPER Lua Script: RHCP Funk-Rock — GROOVE-LOCKED v2
-- Progression: G | Bm | C | D  (2 bars each, 8 bars per repeat)
-- 98 BPM → 20 repeats × 8 bars = 160 bars ≈ 3 min
-- ─────────────────────────────────────────────────────────────────────────────

local reaper = reaper

local BPM           = 98
local BARS_PER_REP  = 8
local TOTAL_REPEATS = 20
local TOTAL_BARS    = TOTAL_REPEATS * BARS_PER_REP
local PPQ           = 960

local CHANNELS = { DRUMS = 1, BASS = 2, GUITAR = 3 }

local NOTES = {
    G  = { bass = 43, chord = {55, 59, 62, 67} },
    Bm = { bass = 47, chord = {59, 62, 66, 71} },
    C  = { bass = 48, chord = {60, 64, 67, 72} },
    D  = { bass = 50, chord = {62, 66, 69, 74} },
}

local DRUMS = {
    KICK=36, SNARE=38, SNARE_RIM=40, HH_CLOSED=42,
    HH_OPEN=46, CRASH=49, TOM_HI=48, TOM_MID=47, TOM_FLOOR=41
}

local PROGRESSION = {
    { chord=NOTES.G,  bars=2, name="G"  },
    { chord=NOTES.Bm, bars=2, name="Bm" },
    { chord=NOTES.C,  bars=2, name="C"  },
    { chord=NOTES.D,  bars=2, name="D"  },
}

local HUMANIZE = { TIMING=4, VELOCITY=7 }

local function humanize(val, range)
    return val + math.random(-range, range)
end

local function CreateTrack(name)
    local idx = reaper.GetNumTracks()
    reaper.InsertTrackAtIndex(idx, true)
    local track = reaper.GetTrack(0, idx)
    reaper.GetSetMediaTrackInfo_String(track, "P_NAME", name, true)
    local totalSecs = TOTAL_BARS * 4 * (60.0 / BPM)
    local item = reaper.CreateNewMIDIItemInProj(track, 0, totalSecs, false)
    return reaper.GetActiveTake(item)
end

local function Note(take, barPos, offset, channel, note, vel, len)
    local ppqStart = math.floor((barPos + offset) * PPQ)
    ppqStart = humanize(ppqStart, HUMANIZE.TIMING)
    vel = math.max(1, math.min(127, humanize(vel, HUMANIZE.VELOCITY)))
    reaper.MIDI_InsertNote(take, false, false,
        ppqStart, ppqStart + math.floor(len * PPQ),
        channel, note, vel, false)
end

local function CreateDrumPattern(take)
    local KICK_BEATS = { 0, 0.5, 2, 2.75, 3.5 }
    local SNARE_BEATS = { 1, 3 }
    local GHOST_BEATS = { 0.25, 0.75, 1.25, 1.75, 2.25, 3.0, 3.25 }

    for bar = 0, TOTAL_BARS - 1 do
        local bp = bar * 4
        local repBar = bar % BARS_PER_REP
        local isStart = repBar == 0
        local isFill  = repBar == BARS_PER_REP - 1

        if isStart then
            Note(take, bp, 0, CHANNELS.DRUMS, DRUMS.CRASH, 112, 1.0)
        end

        for i = 0, 15 do
            local pos = i * 0.25
            local vel = (i % 4 == 0) and 90 or (i % 2 == 0) and 72 or 58
            if not isFill or pos < 2 then
                Note(take, bp, pos, CHANNELS.DRUMS, DRUMS.HH_CLOSED, vel, 0.18)
            end
        end

        if bar % 2 == 0 and not isFill then
            Note(take, bp, 1.5, CHANNELS.DRUMS, DRUMS.HH_OPEN, 85, 0.28)
        end
        if bar % 2 == 1 and not isFill then
            Note(take, bp, 3.5, CHANNELS.DRUMS, DRUMS.HH_OPEN, 80, 0.28)
        end

        if not isFill then
            for _, b in ipairs(KICK_BEATS) do
                Note(take, bp, b, CHANNELS.DRUMS, DRUMS.KICK, 108, 0.35)
            end
        else
            Note(take, bp, 0, CHANNELS.DRUMS, DRUMS.KICK, 108, 0.35)
            Note(take, bp, 2, CHANNELS.DRUMS, DRUMS.KICK, 105, 0.35)
        end

        for _, b in ipairs(SNARE_BEATS) do
            if not isFill or b < 2 then
                local vel = (b == 1) and 112 or 108
                Note(take, bp, b, CHANNELS.DRUMS, DRUMS.SNARE, vel, 0.45)
            end
        end

        for _, b in ipairs(GHOST_BEATS) do
            Note(take, bp, b, CHANNELS.DRUMS, DRUMS.SNARE_RIM, 36, 0.15)
        end

        if not isFill then
            Note(take, bp, 3.0, CHANNELS.DRUMS, DRUMS.SNARE, 78, 0.22)
        end

        if isFill then
            local fillSeq = {
                { 2.0,  DRUMS.TOM_HI,    92 },
                { 2.25, DRUMS.TOM_HI,    88 },
                { 2.5,  DRUMS.TOM_MID,   95 },
                { 2.75, DRUMS.TOM_MID,   90 },
                { 3.0,  DRUMS.TOM_FLOOR, 105 },
                { 3.25, DRUMS.TOM_FLOOR, 100 },
                { 3.5,  DRUMS.SNARE,     110 },
                { 3.75, DRUMS.KICK,      115 },
            }
            for _, f in ipairs(fillSeq) do
                Note(take, bp, f[1], CHANNELS.DRUMS, f[2], f[3], 0.22)
            end
        end
    end
end

local BASS_GROOVES = {
    G = {
        { 0.0,  0,   115, 0.22 },
        { 0.25, 0,   40,  0.12 },
        { 0.5,  12,  92,  0.18 },
        { 0.75, 0,   38,  0.10 },
        { 1.0,  7,   88,  0.20 },
        { 1.25, 0,   35,  0.10 },
        { 1.5,  10,  78,  0.18 },
        { 1.75, 0,   35,  0.10 },
        { 2.0,  0,   112, 0.22 },
        { 2.25, 0,   38,  0.10 },
        { 2.5,  12,  85,  0.15 },
        { 2.75, 9,   80,  0.18 },
        { 3.0,  7,   75,  0.15 },
        { 3.25, 0,   35,  0.10 },
        { 3.5,  -2,  88,  0.18 },
        { 3.75, -1,  82,  0.15 },
    },
    Bm = {
        { 0.0,  0,   112, 0.22 },
        { 0.25, 0,   38,  0.10 },
        { 0.5,  0,   45,  0.12 },
        { 0.75, 3,   85,  0.18 },
        { 1.0,  7,   90,  0.20 },
        { 1.25, 0,   35,  0.10 },
        { 1.5,  12,  88,  0.18 },
        { 1.75, 10,  70,  0.15 },
        { 2.0,  0,   110, 0.22 },
        { 2.25, 0,   35,  0.10 },
        { 2.5,  3,   82,  0.18 },
        { 2.75, 5,   78,  0.15 },
        { 3.0,  3,   72,  0.15 },
        { 3.25, 0,   35,  0.10 },
        { 3.5,  -1,  85,  0.18 },
        { 3.75, -2,  80,  0.15 },
    },
    C = {
        { 0.0,  0,   118, 0.22 },
        { 0.25, 0,   40,  0.10 },
        { 0.5,  12,  95,  0.18 },
        { 0.75, 0,   38,  0.10 },
        { 1.0,  5,   88,  0.20 },
        { 1.25, 0,   35,  0.10 },
        { 1.5,  7,   82,  0.18 },
        { 1.75, 0,   35,  0.10 },
        { 2.0,  0,   115, 0.22 },
        { 2.25, 0,   38,  0.10 },
        { 2.5,  12,  90,  0.15 },
        { 2.75, 9,   82,  0.18 },
        { 3.0,  7,   78,  0.15 },
        { 3.25, 0,   35,  0.10 },
        { 3.5,  2,   90,  0.18 },
        { 3.75, 1,   85,  0.15 },
    },
    D = {
        { 0.0,  0,   115, 0.22 },
        { 0.25, 0,   38,  0.10 },
        { 0.5,  0,   48,  0.12 },
        { 0.75, 12,  88,  0.18 },
        { 1.0,  7,   90,  0.20 },
        { 1.25, 0,   35,  0.10 },
        { 1.5,  10,  80,  0.18 },
        { 1.75, 0,   35,  0.10 },
        { 2.0,  0,   112, 0.22 },
        { 2.25, 0,   35,  0.10 },
        { 2.5,  7,   85,  0.18 },
        { 2.75, 5,   80,  0.15 },
        { 3.0,  2,   75,  0.15 },
        { 3.25, 0,   35,  0.10 },
        { 3.5,  -5,  92,  0.18 },
        { 3.75, -7,  88,  0.15 },
    },
}

local nameToGroove = {
    G=BASS_GROOVES.G, Bm=BASS_GROOVES.Bm, C=BASS_GROOVES.C, D=BASS_GROOVES.D
}

local function CreateBassLine(take)
    local current_bar = 0
    for _ = 1, TOTAL_REPEATS do
        for _, section in ipairs(PROGRESSION) do
            local root   = section.chord.bass
            local groove = nameToGroove[section.name]
            for bar = 0, section.bars - 1 do
                local barPos = (current_bar + bar) * 4
                for _, step in ipairs(groove) do
                    local note = root + step[2]
                    while note > 60 do note = note - 12 end
                    while note < 28 do note = note + 12 end
                    local vel = math.max(1, math.min(127, humanize(step[3], HUMANIZE.VELOCITY)))
                    local ppqStart = math.floor((barPos + step[1]) * PPQ)
                    ppqStart = humanize(ppqStart, HUMANIZE.TIMING)
                    reaper.MIDI_InsertNote(take, false, false,
                        ppqStart,
                        ppqStart + math.floor(step[4] * PPQ),
                        CHANNELS.BASS, note, vel, false)
                end
            end
            current_bar = current_bar + section.bars
        end
    end
end

local function CreateRhythmGuitar(take)
    local GUITAR_RIFF = {
        { 0.25, 55, 0.15, false },
        { 0.75, 88, 0.35, true  },
        { 1.0,  98, 0.45, true  },
        { 1.25, 52, 0.15, false },
        { 1.5,  82, 0.32, true  },
        { 1.75, 48, 0.12, false },
        { 2.25, 55, 0.15, false },
        { 2.5,  85, 0.35, true  },
        { 3.0,  102,0.45, true  },
        { 3.25, 50, 0.15, false },
        { 3.5,  78, 0.30, true  },
        { 3.75, 45, 0.12, false },
    }
    local current_bar = 0
    for _ = 1, TOTAL_REPEATS do
        for _, section in ipairs(PROGRESSION) do
            local chord = section.chord.chord
            for bar = 0, section.bars - 1 do
                local barPos = (current_bar + bar) * 4
                local isStart = (bar == 0 and current_bar % BARS_PER_REP == 0)
                if isStart then
                    for _, n in ipairs(chord) do
                        Note(take, barPos, 0, CHANNELS.GUITAR, n, 100, 0.8)
                    end
                end
                for _, s in ipairs(GUITAR_RIFF) do
                    local notesToPlay = s[4] and chord or {chord[3], chord[4]}
                    for _, n in ipairs(notesToPlay) do
                        Note(take, barPos, s[1], CHANNELS.GUITAR, n,
                            humanize(s[2], HUMANIZE.VELOCITY), s[3])
                    end
                end
            end
            current_bar = current_bar + section.bars
        end
    end
end

local function Main()
    reaper.PreventUIRefresh(1)
    reaper.Undo_BeginBlock()
    math.randomseed(os.time())
    reaper.SetCurrentBPM(0, BPM, true)
    local drum_take   = CreateTrack("Drums (RHCP Groove-Locked)")
    local bass_take   = CreateTrack("Bass (RHCP Groove-Locked)")
    local guitar_take = CreateTrack("Guitar (Frusciante)")
    CreateDrumPattern(drum_take)
    CreateBassLine(bass_take)
    CreateRhythmGuitar(guitar_take)
    reaper.MIDI_Sort(drum_take)
    reaper.MIDI_Sort(bass_take)
    reaper.MIDI_Sort(guitar_take)
    reaper.Undo_EndBlock("RHCP Groove-Locked v2", -1)
    reaper.PreventUIRefresh(-1)
    reaper.UpdateArrange()
    reaper.ShowMessageBox(
        "RHCP Groove-Locked v2 generated!\\n\\n" ..
        "G | Bm | C | D  (2 bars each)\\n" ..
        "160 bars ≈ 3 min at 98 BPM\\n\\n" ..
        "Kick+bass locked on beats 1 & 3\\n" ..
        "Ghost notes fill gaps between kicks\\n" ..
        "Guitar avoids kick+bass downbeats",
        "Groove-Locked v2", 0)
end

Main()
`,

  boyuke: `-- ============================================================
--  BoyWithUke Groove-Locked Backing Track  v2
--  REAPER Lua Script
--  Em | C | G | D  --  160 bars @ 85 BPM  ~4.5 min
--  Sparse indie kick locked with melodic bass on beats 1 & 3
-- ============================================================

local BPM        = 85
local PPQ        = 960
local SWING      = 0
local REPEATS    = 20
local HUMANIZE_T = 4
local HUMANIZE_V = 7

local CH_DRUMS  = 0
local CH_BASS   = 1
local CH_GUITAR = 2

local KICK      = 36
local SNARE     = 38
local HH_CLOSED = 42
local HH_OPEN   = 46
local CRASH     = 49
local TOM_HI    = 48
local TOM_LOW   = 45

local PROGRESSION = {
  { name="Em", root=40, chord={52,55,59,64}, bars=2 },
  { name="C",  root=48, chord={48,52,55,60}, bars=2 },
  { name="G",  root=43, chord={43,47,50,55}, bars=2 },
  { name="D",  root=50, chord={50,54,57,62}, bars=2 },
}

local BARS_PER_REPEAT = 0
for _, c in ipairs(PROGRESSION) do
  BARS_PER_REPEAT = BARS_PER_REPEAT + c.bars
end

local function B(beats) return math.floor(beats * PPQ + 0.5) end
local function Hv(v, r) return math.max(1, math.min(127, v + math.random(-r, r))) end
local function Ht(t, r) return t + math.random(-r, r) end

local function Note(take, barStart, beatOff, ch, note, vel, lenBeats)
  local pos = Ht(barStart + B(beatOff), HUMANIZE_T)
  if pos < 0 then pos = 0 end
  reaper.MIDI_InsertNote(take, false, false,
    pos, pos + B(lenBeats), ch, note, Hv(vel, HUMANIZE_V), false)
end

local function CreateTrack(name, totalBars)
  local idx   = reaper.CountTracks(0)
  reaper.InsertTrackAtIndex(idx, true)
  local track = reaper.GetTrack(0, idx)
  reaper.GetSetMediaTrackInfo_String(track, "P_NAME", name, true)
  local totalSecs = totalBars * 4 * (60.0 / BPM)
  local item  = reaper.CreateNewMIDIItemInProj(track, 0, totalSecs, false)
  return reaper.GetActiveTake(item)
end

local function CreateDrumPattern(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      for b = 0, chord.bars - 1 do
        local globalBar      = rep * BARS_PER_REPEAT + barInRepeat
        local barStart       = globalBar * B(4)
        local isSectionStart = (barInRepeat == 0) and (b == 0)
        local isLastBar      = (barInRepeat == BARS_PER_REPEAT - 1) and (b == chord.bars - 1)

        if isSectionStart then
          Note(take, barStart, 0, CH_DRUMS, CRASH, 85, 0.25)
        end

        Note(take, barStart, 0, CH_DRUMS, KICK, 87, 0.18)
        Note(take, barStart, 2, CH_DRUMS, KICK, 85, 0.18)
        Note(take, barStart, 1, CH_DRUMS, SNARE, 81, 0.22)
        Note(take, barStart, 3, CH_DRUMS, SNARE, 80, 0.22)

        for beat = 0, 3 do
          Note(take, barStart, beat + 0,   CH_DRUMS, HH_CLOSED, 52, 0.12)
          Note(take, barStart, beat + 0.5, CH_DRUMS, HH_CLOSED, 40, 0.10)
        end

        if globalBar % 2 == 1 then
          Note(take, barStart, 3.5, CH_DRUMS, HH_OPEN, 55, 0.40)
        end

        if isLastBar then
          Note(take, barStart, 2.5,  CH_DRUMS, TOM_HI,  72, 0.20)
          Note(take, barStart, 3.0,  CH_DRUMS, TOM_HI,  68, 0.20)
          Note(take, barStart, 3.5,  CH_DRUMS, TOM_LOW, 65, 0.20)
        end

        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local BASS_GROOVES = {
  Em = {
    { 0.0,  0,  95, 0.50 },
    { 0.5,  7,  68, 0.35 },
    { 1.0,  12, 78, 0.38 },
    { 1.5,  7,  62, 0.30 },
    { 2.0,  0,  92, 0.50 },
    { 2.5,  3,  65, 0.35 },
    { 3.0,  7,  72, 0.38 },
    { 3.5,  5,  60, 0.30 },
  },
  C = {
    { 0.0,  0,  95, 0.50 },
    { 0.5,  4,  66, 0.35 },
    { 1.0,  7,  78, 0.38 },
    { 1.5,  4,  62, 0.30 },
    { 2.0,  0,  92, 0.50 },
    { 2.5,  12, 64, 0.35 },
    { 3.0,  7,  74, 0.38 },
    { 3.5,  2,  60, 0.30 },
  },
  G = {
    { 0.0,  0,  95, 0.50 },
    { 0.5,  7,  68, 0.35 },
    { 1.0,  12, 78, 0.38 },
    { 1.5,  7,  62, 0.30 },
    { 2.0,  0,  92, 0.50 },
    { 2.5,  4,  64, 0.35 },
    { 3.0,  7,  72, 0.38 },
    { 3.5,  9,  60, 0.30 },
  },
  D = {
    { 0.0,  0,  95, 0.50 },
    { 0.5,  7,  68, 0.35 },
    { 1.0,  12, 78, 0.38 },
    { 1.5,  7,  62, 0.30 },
    { 2.0,  0,  92, 0.50 },
    { 2.5,  4,  64, 0.35 },
    { 3.0,  7,  72, 0.38 },
    { 3.5, -1,  60, 0.30 },
  },
}

local function CreateBassLine(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local groove = BASS_GROOVES[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar = rep * BARS_PER_REPEAT + barInRepeat
        local barStart  = globalBar * B(4)
        for _, step in ipairs(groove) do
          local midiNote = chord.root + step[2]
          if midiNote < 0   then midiNote = midiNote + 12 end
          if midiNote > 127 then midiNote = midiNote - 12 end
          Note(take, barStart, step[1], CH_BASS, midiNote, step[3], step[4])
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local GUITAR_PATTERNS = {
  Em = {
    { 0.0,  1, 72, 0.60 },
    { 0.25, 2, 58, 0.45 },
    { 0.5,  3, 62, 0.40 },
    { 0.75, 4, 55, 0.38 },
    { 1.0,  3, 65, 0.40 },
    { 1.25, 2, 58, 0.38 },
    { 1.5,  4, 62, 0.40 },
    { 1.75, 3, 55, 0.35 },
    { 2.25, 2, 60, 0.40 },
    { 2.5,  3, 64, 0.38 },
    { 2.75, 4, 55, 0.35 },
    { 3.0,  3, 65, 0.40 },
    { 3.25, 2, 58, 0.38 },
    { 3.5,  4, 62, 0.38 },
    { 3.75, 3, 55, 0.35 },
  },
  C = {
    { 0.25, 2, 58, 0.45 },
    { 0.5,  3, 62, 0.40 },
    { 0.75, 4, 55, 0.38 },
    { 1.0,  3, 65, 0.40 },
    { 1.25, 2, 58, 0.38 },
    { 1.5,  4, 62, 0.40 },
    { 1.75, 3, 55, 0.35 },
    { 2.25, 2, 60, 0.40 },
    { 2.5,  3, 64, 0.38 },
    { 2.75, 4, 55, 0.35 },
    { 3.0,  3, 65, 0.40 },
    { 3.25, 2, 58, 0.38 },
    { 3.5,  4, 62, 0.38 },
    { 3.75, 1, 55, 0.35 },
  },
  G = {
    { 0.25, 2, 58, 0.45 },
    { 0.5,  3, 62, 0.40 },
    { 0.75, 4, 55, 0.38 },
    { 1.0,  3, 65, 0.40 },
    { 1.25, 4, 58, 0.38 },
    { 1.5,  3, 62, 0.40 },
    { 1.75, 2, 55, 0.35 },
    { 2.25, 1, 60, 0.40 },
    { 2.5,  3, 64, 0.38 },
    { 2.75, 4, 55, 0.35 },
    { 3.0,  3, 65, 0.40 },
    { 3.25, 2, 58, 0.38 },
    { 3.5,  4, 62, 0.38 },
    { 3.75, 3, 55, 0.35 },
  },
  D = {
    { 0.25, 2, 58, 0.45 },
    { 0.5,  3, 62, 0.40 },
    { 0.75, 4, 55, 0.38 },
    { 1.0,  3, 65, 0.40 },
    { 1.25, 2, 58, 0.38 },
    { 1.5,  4, 62, 0.40 },
    { 1.75, 3, 55, 0.35 },
    { 2.25, 2, 60, 0.40 },
    { 2.5,  3, 64, 0.38 },
    { 2.75, 4, 55, 0.35 },
    { 3.0,  4, 65, 0.40 },
    { 3.25, 3, 62, 0.38 },
    { 3.5,  2, 58, 0.38 },
    { 3.75, 1, 55, 0.35 },
  },
}

local function CreateRhythmGuitar(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local pattern = GUITAR_PATTERNS[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar      = rep * BARS_PER_REPEAT + barInRepeat
        local barStart       = globalBar * B(4)
        local isSectionStart = (barInRepeat == 0) and (b == 0)
        for _, step in ipairs(pattern) do
          local beatOff   = step[1]
          local noteIdx   = step[2]
          local vel       = step[3]
          local lenB      = step[4]
          local shouldPlay = true
          if beatOff == 0.0 then shouldPlay = isSectionStart end
          if shouldPlay then
            local n = chord.chord[noteIdx]
            if n then
              Note(take, barStart, beatOff, CH_GUITAR, n, vel, lenB)
            end
          end
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local function Main()
  math.randomseed(os.time())
  reaper.SetCurrentBPM(0, BPM, true)
  local totalBars = REPEATS * BARS_PER_REPEAT
  reaper.Undo_BeginBlock()
  local drumTake   = CreateTrack("Drums (Indie Sparse)",  totalBars)
  local bassTake   = CreateTrack("Bass (Melodic Indie)",  totalBars)
  local guitarTake = CreateTrack("Guitar (Fingerpicked)", totalBars)
  CreateDrumPattern(drumTake,    totalBars)
  CreateBassLine(bassTake,       totalBars)
  CreateRhythmGuitar(guitarTake, totalBars)
  reaper.MIDI_Sort(drumTake)
  reaper.MIDI_Sort(bassTake)
  reaper.MIDI_Sort(guitarTake)
  reaper.Undo_EndBlock("BoyWithUke Groove-Locked v2", -1)
  reaper.UpdateArrange()
  reaper.ShowMessageBox(
    "BoyWithUke Groove-Locked v2\\n" ..
    "Em | C | G | D — 160 bars ≈ 4.5 min at 85 BPM\\n\\n" ..
    "Kick+bass locked on beats 1 & 3\\n" ..
    "Sparse indie drums, melodic bass fills\\n" ..
    "Fingerpicked arpeggios (not strums)",
    "Done!", 0)
end

Main()
`,

  rock: `-- ============================================================
--  Classic Rock Groove-Locked Backing Track  v2
--  REAPER Lua Script
--  A | D | E  --  160 bars @ 112 BPM  ~3.5 min
--  Aggressive kick locked with root/5th bass on beats 1, 1&, 3
-- ============================================================

local BPM        = 112
local PPQ        = 960
local SWING      = 0
local REPEATS    = 20
local HUMANIZE_T = 3
local HUMANIZE_V = 7

local CH_DRUMS  = 0
local CH_BASS   = 1
local CH_GUITAR = 2

local KICK      = 36
local SNARE     = 38
local HH_CLOSED = 42
local HH_OPEN   = 46
local CRASH     = 49
local RIDE      = 51
local TOM_HI    = 48
local TOM_MID   = 47
local TOM_LOW   = 45
local TOM_FLOOR = 41

local PROGRESSION = {
  { name="A", root=45, chord={57,61,64,69}, bars=4 },
  { name="D", root=50, chord={62,66,69,74}, bars=2 },
  { name="E", root=52, chord={64,68,71,76}, bars=2 },
}

local BARS_PER_REPEAT = 0
for _, c in ipairs(PROGRESSION) do
  BARS_PER_REPEAT = BARS_PER_REPEAT + c.bars
end

local function B(beats) return math.floor(beats * PPQ + 0.5) end
local function Hv(v, r) return math.max(1, math.min(127, v + math.random(-r, r))) end
local function Ht(t, r) return t + math.random(-r, r) end

local function Note(take, barStart, beatOff, ch, note, vel, lenBeats)
  local pos = Ht(barStart + B(beatOff), HUMANIZE_T)
  if pos < 0 then pos = 0 end
  reaper.MIDI_InsertNote(take, false, false,
    pos, pos + B(lenBeats), ch, note, Hv(vel, HUMANIZE_V), false)
end

local function CreateTrack(name, totalBars)
  local idx   = reaper.CountTracks(0)
  reaper.InsertTrackAtIndex(idx, true)
  local track = reaper.GetTrack(0, idx)
  reaper.GetSetMediaTrackInfo_String(track, "P_NAME", name, true)
  local totalSecs = totalBars * 4 * (60.0 / BPM)
  local item  = reaper.CreateNewMIDIItemInProj(track, 0, totalSecs, false)
  return reaper.GetActiveTake(item)
end

local function CreateDrumPattern(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      for b = 0, chord.bars - 1 do
        local globalBar      = rep * BARS_PER_REPEAT + barInRepeat
        local barStart       = globalBar * B(4)
        local isSectionStart = (barInRepeat == 0) and (b == 0)
        local isLastBar      = (barInRepeat == BARS_PER_REPEAT - 1) and (b == chord.bars - 1)

        if isSectionStart then
          Note(take, barStart, 0, CH_DRUMS, CRASH, 110, 0.20)
        end

        Note(take, barStart, 0,   CH_DRUMS, KICK, 117, 0.18)
        Note(take, barStart, 0.5, CH_DRUMS, KICK, 105, 0.16)
        Note(take, barStart, 2,   CH_DRUMS, KICK, 115, 0.18)

        if globalBar % 2 == 0 then
          Note(take, barStart, 1.5, CH_DRUMS, KICK, 98, 0.15)
        end

        Note(take, barStart, 1, CH_DRUMS, SNARE, 114, 0.22)
        Note(take, barStart, 3, CH_DRUMS, SNARE, 112, 0.22)

        for beat = 0, 3 do
          Note(take, barStart, beat + 0,   CH_DRUMS, HH_CLOSED, 85, 0.12)
          Note(take, barStart, beat + 0.5, CH_DRUMS, HH_CLOSED, 68, 0.10)
        end

        if globalBar % 2 == 1 then
          Note(take, barStart, 1.5, CH_DRUMS, HH_OPEN, 88, 0.30)
        end

        Note(take, barStart, 3.5, CH_DRUMS, RIDE, 72, 0.15)

        if isLastBar then
          local tomNotes = { TOM_HI, TOM_HI, TOM_MID, TOM_MID, TOM_LOW, TOM_FLOOR }
          local tomBeats = { 2.5, 2.75, 3.0, 3.25, 3.5, 3.75 }
          local tomVels  = { 110, 105, 102, 98, 95, 92 }
          for i = 1, 6 do
            Note(take, barStart, tomBeats[i], CH_DRUMS, tomNotes[i], tomVels[i], 0.18)
          end
          Note(take, barStart, 3.5,  CH_DRUMS, KICK, 112, 0.14)
          Note(take, barStart, 3.75, CH_DRUMS, KICK, 108, 0.14)
        end

        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local BASS_GROOVES = {
  A = {
    { 0.0,  0,  115, 0.42 },
    { 0.5,  7,  108, 0.38 },
    { 1.0,  9,   92, 0.35 },
    { 1.5,  7,   85, 0.30 },
    { 2.0,  0,  112, 0.42 },
    { 2.5,  7,   88, 0.35 },
    { 3.0,  5,   90, 0.35 },
    { 3.5,  4,   85, 0.30 },
  },
  D = {
    { 0.0,  0,  115, 0.42 },
    { 0.5,  7,  108, 0.38 },
    { 1.0,  9,   90, 0.35 },
    { 1.5,  5,   85, 0.30 },
    { 2.0,  0,  112, 0.42 },
    { 2.5,  7,   88, 0.35 },
    { 3.0,  9,   88, 0.35 },
    { 3.5,  7,   82, 0.30 },
  },
  E = {
    { 0.0,  0,  115, 0.42 },
    { 0.5,  7,  108, 0.38 },
    { 1.0,  12,  90, 0.35 },
    { 1.5,  7,   85, 0.30 },
    { 2.0,  0,  112, 0.42 },
    { 2.5,  7,   88, 0.35 },
    { 3.0,  5,   88, 0.35 },
    { 3.5, -1,   85, 0.30 },
  },
}

local function CreateBassLine(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local groove = BASS_GROOVES[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar = rep * BARS_PER_REPEAT + barInRepeat
        local barStart  = globalBar * B(4)
        for _, step in ipairs(groove) do
          local midiNote = chord.root + step[2]
          if midiNote < 0   then midiNote = midiNote + 12 end
          if midiNote > 127 then midiNote = midiNote - 12 end
          Note(take, barStart, step[1], CH_BASS, midiNote, step[3], step[4])
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local GUITAR_PATTERNS = {
  A = {
    { 0.0,   true,  98, 0.45 },
    { 0.75,  false, 82, 0.30 },
    { 1.0,   true,  92, 0.38 },
    { 1.5,   false, 78, 0.28 },
    { 2.75,  false, 84, 0.30 },
    { 3.0,   true,  90, 0.38 },
    { 3.5,   false, 80, 0.28 },
  },
  D = {
    { 0.75,  false, 80, 0.30 },
    { 1.0,   true,  90, 0.38 },
    { 1.5,   false, 76, 0.28 },
    { 2.75,  false, 82, 0.30 },
    { 3.0,   true,  88, 0.38 },
    { 3.5,   false, 78, 0.28 },
  },
  E = {
    { 0.75,  false, 84, 0.30 },
    { 1.0,   true,  94, 0.38 },
    { 1.5,   false, 80, 0.28 },
    { 2.75,  false, 86, 0.30 },
    { 3.0,   true,  92, 0.38 },
    { 3.5,   false, 82, 0.28 },
  },
}

local function CreateRhythmGuitar(take, totalBars)
  for rep = 0, REPEATS - 1 do
    local barInRepeat = 0
    for _, chord in ipairs(PROGRESSION) do
      local pattern = GUITAR_PATTERNS[chord.name]
      for b = 0, chord.bars - 1 do
        local globalBar      = rep * BARS_PER_REPEAT + barInRepeat
        local barStart       = globalBar * B(4)
        local isSectionStart = (barInRepeat == 0) and (b == 0)
        for _, step in ipairs(pattern) do
          local beatOff    = step[1]
          local useFullChord = step[2]
          local vel        = step[3]
          local lenB       = step[4]
          local shouldPlay = true
          if beatOff == 0.0 then shouldPlay = isSectionStart end
          if shouldPlay then
            local notes
            if useFullChord then
              notes = chord.chord
            else
              notes = { chord.chord[3], chord.chord[4] }
            end
            for _, n in ipairs(notes) do
              Note(take, barStart, beatOff, CH_GUITAR, n, vel, lenB)
            end
          end
        end
        barInRepeat = barInRepeat + 1
      end
    end
  end
end

local function Main()
  math.randomseed(os.time())
  reaper.SetCurrentBPM(0, BPM, true)
  local totalBars = REPEATS * BARS_PER_REPEAT
  reaper.Undo_BeginBlock()
  local drumTake   = CreateTrack("Drums (Classic Rock)",  totalBars)
  local bassTake   = CreateTrack("Bass (Classic Rock)",   totalBars)
  local guitarTake = CreateTrack("Guitar (Power Chords)", totalBars)
  CreateDrumPattern(drumTake,    totalBars)
  CreateBassLine(bassTake,       totalBars)
  CreateRhythmGuitar(guitarTake, totalBars)
  reaper.MIDI_Sort(drumTake)
  reaper.MIDI_Sort(bassTake)
  reaper.MIDI_Sort(guitarTake)
  reaper.Undo_EndBlock("Classic Rock Groove-Locked v2", -1)
  reaper.UpdateArrange()
  reaper.ShowMessageBox(
    "Classic Rock Groove-Locked v2\\n" ..
    "A | D | E — 160 bars ≈ 3.5 min at 112 BPM\\n\\n" ..
    "Kick: beat 1 + 'and of 1' + beat 3 (locked with bass)\\n" ..
    "Bass: root on beat 1, 5th on 'and of 1', root on beat 3\\n" ..
    "Guitar: power chord hits on backbeats only",
    "Done!", 0)
end

Main()
`,
};

// ─── Main Entry Point ────────────────────────────────────────────────────────
// For named presets, return the groove-locked script directly.
// For "custom", use the parametric engine below.

export function generateLua(config: TrackConfig): string {
  const scriptKey = config.preset?.toLowerCase().replace(/[^a-z]/g, "");
  // Map preset display names → script keys
  const presetKeyMap: Record<string, string> = {
    ledzeppelin: "zeppelin",
    zeppelin: "zeppelin",
    "12barblues": "blues",
    blues: "blues",
    rhcpfunkrock: "rhcp",
    rhcpfunk: "rhcp",
    rhcp: "rhcp",
    boywithukeindiealt: "boyuke",
    boywithukeindiealtpop: "boyuke",
    boywithukeindiealtpopemorap: "boyuke",
    boywithuke: "boyuke",
    boyuke: "boyuke",
    classicrock: "rock",
    rock: "rock",
  };

  const key = presetKeyMap[scriptKey ?? ""];
  if (key && GROOVE_LOCKED_SCRIPTS[key]) {
    return GROOVE_LOCKED_SCRIPTS[key];
  }

  // ── Parametric engine for Custom mode ──────────────────────────────────────
  return generateParametricLua(config);
}

// ─── Pattern Libraries (used by Custom mode only) ───────────────────────────

type DrumHit = { note: string; beat: number; vel: number; dur: number };

const DRUM_PATTERNS: Record<string, (swing: number, barIndex: number, barsPerRep: number) => DrumHit[]> = {
  bonham: (swing, barIdx, barsPerRep) => {
    const s = 0.5 + (swing / 100) * 0.25;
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

function drumNoteConst(name: string): string {
  const map: Record<string, number> = {
    KICK: 36, SNARE: 38, SNARE_RIM: 40, HH_CLOSED: 42, HH_OPEN: 46,
    CRASH: 49, RIDE: 51, TOM_HI: 48, TOM_MID: 47, TOM_LOW: 45, TOM_FLOOR: 41,
  };
  return String(map[name] ?? 36);
}

function generateParametricLua(config: TrackConfig): string {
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

  const drumPatternFn = DRUM_PATTERNS[drumFeel] || DRUM_PATTERNS.bonham;
  const sections = progression.map((chord, i) => ({
    chord,
    bars: barsPerChord[i] || 2,
    notes: chordMidiNotes(chord),
    bass: bassRoot(chord),
  }));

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
  local totalSecs  = totalBeats * (60.0 / ${bpm})
  local item = reaper.CreateNewMIDIItemInProj(track, 0, totalSecs, false)
  reaper.SetMediaItemInfo_Value(item, "B_LOOPSRC", 0)
  return reaper.GetActiveTake(item)
end

local function InsertNotes(take, notes, channel)
  for _, n in ipairs(notes) do
    reaper.MIDI_InsertNote(take, false, false, n[1], n[2], channel, n[3], n[4], false)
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
    description: "Bonham groove · C–F–G · swung 8ths · JPJ bass locked to kick",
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
    description: "Shuffle feel · E7–A7–B7 · walking bass locked to kick · swung 0.67",
    icon: "🎸",
    config: {
      preset: "12-Bar Blues",
      key: "E",
      progression: ["E7", "A7", "E7", "B7", "A7", "E7", "B7"],
      barsPerChord: [4, 2, 2, 1, 1, 1, 1],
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
    description: "Funk-rock · G–Bm–C–D · slap bass · 16th drums · groove-locked",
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
    description: "Lo-fi indie · Em–C–G–D · sparse drums · fingerpicked arpeggios",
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
      swingAmount: 0,
    },
  },
  {
    id: "rock",
    label: "Classic Rock",
    description: "Driving rock · A–D–E · kick+bass locked · power chord backbeats",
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
      swingAmount: 0,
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
