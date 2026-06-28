import { ConvexReactClient } from "convex/react";

let client: ConvexReactClient | null = null;

export function isOnlineEnabled(): boolean {
  return Boolean(import.meta.env.VITE_CONVEX_URL);
}

export function createConvexClient(): ConvexReactClient {
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url) {
    throw new Error("VITE_CONVEX_URL is required to create a Convex client.");
  }
  client ??= new ConvexReactClient(url);
  return client;
}
