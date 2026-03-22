import { pgTable, text, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// No DB needed for MVP — pure frontend generation
// Keeping schema minimal for future preset saving
export const presets = {
  id: "",
  name: "",
};

export type TrackConfig = {
  preset: string;
  key: string;
  progression: string[];
  barsPerChord: number[];
  bpm: number;
  durationMinutes: number;
  drumFeel: string;
  bassStyle: string;
  guitarDensity: string;
  humanization: number;
  swingAmount: number;
};
