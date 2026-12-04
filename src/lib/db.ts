"use client";

import { useSyncExternalStore } from "react";
import type { ApiConnection, ChatMessage, Conversation, Database, Settings } from "./types";

/**
 * The whole "database": one JSON document in the browser's localStorage.
 * No server, no setup, works on Vercel, and API keys never leave the user's
 * browser except to be relayed to the provider they belong to.
 */
const STORAGE_KEY = "free-ai-chatbot:db:v1";
const SAVE_DELAY_MS = 250;

export const DEFAULT_CONNECTION_ID = "builtin-pollinations";

const DEFAULT_SETTINGS: Settings = {
  systemPrompt: "You are a helpful assistant. Answer clearly and use Markdown when it helps.",
  temperature: 0.7,
  lastConnectionId: DEFAULT_CONNECTION_ID,
  lastModel: "openai-fast",
};

function createDefaultDb(): Database {
  return {
    version: 1,
    connections: [
      {
        id: DEFAULT_CONNECTION_ID,
        provider: "pollinations",
        name: "Pollinations (no key)",
        apiKey: "",
        createdAt: 0,
      },
    ],
    conversations: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

/** Fills in anything missing so older or hand-edited data still loads. */
function normalize(raw: unknown): Database {
  const base = createDefaultDb();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<Database>;
  return {
    version: 1,
    connections: Array.isArray(data.connections) ? data.connections : base.connections,
    conversations: Array.isArray(data.conversations) ? data.conversations : [],
    settings: { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) },
  };
}

// The server never has a database; it renders the empty default until the browser takes over.
const SERVER_SNAPSHOT = createDefaultDb();

let state: Database | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function load(): Database {
  if (state) return state;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    state = stored ? normalize(JSON.parse(stored)) : createDefaultDb();
  } catch {
    state = createDefaultDb();
  }
  return state;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function save() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  if (!state) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error("Could not save chat data (storage may be full):", err);
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(save, SAVE_DELAY_MS);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("pagehide", save);
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("pagehide", save);
      window.removeEventListener("storage", onStorage);
    }
  };
}

/** Keeps several open tabs in sync. */
function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY) return;
  try {
    state = event.newValue ? normalize(JSON.parse(event.newValue)) : createDefaultDb();
    emit();
  } catch {
    // Ignore malformed data written by another tab.
  }
}

export const db = {
  get: load,

  /** Applies an immutable update, re-renders subscribers and saves shortly after. */
  update(updater: (current: Database) => Database) {
    state = updater(load());
    emit();
    scheduleSave();
  },

  exportJson(): string {
    return JSON.stringify(load(), null, 2);
  },

  importJson(json: string) {
    const parsed = normalize(JSON.parse(json));
    state = parsed;
    save();
    emit();
  },

  reset() {
    state = createDefaultDb();
    save();
    emit();
  },
};

export function useDb(): Database {
  return useSyncExternalStore(subscribe, load, () => SERVER_SNAPSHOT);
}

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------- Small helpers used by the UI ----------

export function createMessage(role: ChatMessage["role"], content: string, model?: string): ChatMessage {
  return { id: newId(), role, content, model, createdAt: Date.now() };
}

export function createConversation(title: string, first: ChatMessage, connectionId: string, model: string): Conversation {
  const now = Date.now();
  return { id: newId(), title, messages: [first], connectionId, model, createdAt: now, updatedAt: now };
}

/** Appends a message to a conversation and marks it as recently used. */
export function appendMessage(conversationId: string, message: ChatMessage) {
  updateConversation(conversationId, (c) => ({ ...c, messages: [...c.messages, message], updatedAt: Date.now() }));
}

export function updateConversation(id: string, patch: (c: Conversation) => Conversation) {
  db.update((d) => ({
    ...d,
    conversations: d.conversations.map((c) => (c.id === id ? patch(c) : c)),
  }));
}

export function saveConnection(connection: ApiConnection) {
  db.update((d) => {
    const exists = d.connections.some((c) => c.id === connection.id);
    return {
      ...d,
      connections: exists
        ? d.connections.map((c) => (c.id === connection.id ? connection : c))
        : [...d.connections, connection],
    };
  });
}

export function deleteConnection(id: string) {
  db.update((d) => ({
    ...d,
    connections: d.connections.filter((c) => c.id !== id),
    settings:
      d.settings.lastConnectionId === id ? { ...d.settings, lastConnectionId: null, lastModel: null } : d.settings,
    conversations: d.conversations.map((c) => (c.connectionId === id ? { ...c, connectionId: null } : c)),
  }));
}

export function updateSettings(patch: Partial<Settings>) {
  db.update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
}
