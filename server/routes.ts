import type { Express } from "express";
import { createServer, type Server } from "http";

export async function registerRoutes(app: Express): Promise<Server> {
  // All generation is client-side; no API routes needed for MVP
  const httpServer = createServer(app);
  return httpServer;
}
