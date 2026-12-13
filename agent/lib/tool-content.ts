import type { TOOLS } from "./schemas";

/** Tools whose result carries a `text` written for chat: it goes first in the content, the JSON after. */
export const CHAT_TEXT = new Set<keyof typeof TOOLS>(["crossing_window", "heavy_vehicles", "pass_profile"]);

/** The text a model reads: for crossing_window, heavy_vehicles and pass_profile the chat text first, then the JSON. */
export function toolContent(name: keyof typeof TOOLS, result: unknown) {
  const json = { type: "text" as const, text: JSON.stringify(result) };
  const text = CHAT_TEXT.has(name) ? (result as { text?: unknown }).text : undefined;
  return typeof text === "string" ? [{ type: "text" as const, text }, json] : [json];
}
