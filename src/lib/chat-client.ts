"use client";

import { PROVIDERS } from "./providers";
import type { ApiConnection, ChatRequestBody, UpstreamTarget } from "./types";

export function targetOf(connection: ApiConnection): UpstreamTarget {
  return {
    provider: connection.provider,
    apiKey: connection.apiKey,
    baseUrl: connection.baseUrl,
    accountId: connection.accountId,
  };
}

/** Models to offer for a saved API: the last fetched list, else the provider's free defaults. */
export function modelsFor(connection: ApiConnection | undefined): string[] {
  if (!connection) return [];
  if (connection.models?.length) return connection.models;
  return PROVIDERS[connection.provider].defaultModels;
}

async function errorFrom(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data?.error) return typeof data.error === "string" ? data.error : JSON.stringify(data.error);
  } catch {
    // fall through
  }
  return `Request failed with status ${res.status}.`;
}

export async function fetchModels(connection: ApiConnection): Promise<string[]> {
  const res = await fetch("/api/models", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(targetOf(connection)),
  });
  if (!res.ok) throw new Error(await errorFrom(res));
  const data = (await res.json()) as { models: string[] };
  return data.models;
}

export interface StreamHandlers {
  onDelta: (delta: { content?: string; reasoning?: string }) => void;
}

interface CompletionChunk {
  choices?: {
    delta?: { content?: string | null; reasoning?: string | null; reasoning_content?: string | null };
    message?: { content?: string | null; reasoning?: string | null; reasoning_content?: string | null };
  }[];
  error?: { message?: string } | string;
}

function handleChunk(chunk: CompletionChunk, onDelta: StreamHandlers["onDelta"]) {
  if (chunk.error) {
    throw new Error(typeof chunk.error === "string" ? chunk.error : (chunk.error.message ?? "The provider returned an error."));
  }
  const choice = chunk.choices?.[0];
  const part = choice?.delta ?? choice?.message;
  if (!part) return;
  const reasoning = part.reasoning_content ?? part.reasoning ?? undefined;
  const content = part.content ?? undefined;
  if (reasoning || content) onDelta({ content: content || undefined, reasoning: reasoning || undefined });
}

/** Sends the conversation through /api/chat and streams the answer back piece by piece. */
export async function streamChat(body: ChatRequestBody, handlers: StreamHandlers, signal: AbortSignal) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) throw new Error(await errorFrom(res));

  // Some servers ignore `stream: true` and answer with a single JSON object.
  if ((res.headers.get("content-type") ?? "").includes("application/json")) {
    handleChunk((await res.json()) as CompletionChunk, handlers.onDelta);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let chunk: CompletionChunk;
      try {
        chunk = JSON.parse(data);
      } catch {
        continue; // ignore keep-alive or malformed lines
      }
      handleChunk(chunk, handlers.onDelta);
    }
  }
}

/** Some models put their reasoning inside <think>…</think> in the answer itself. */
export function splitThinking(content: string): { thinking: string; answer: string } {
  const match = content.match(/^\s*<think>([\s\S]*?)(<\/think>|$)/);
  if (!match) return { thinking: "", answer: content };
  return { thinking: match[1].trim(), answer: content.slice(match[0].length).trimStart() };
}
