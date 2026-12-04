export type ProviderId =
  | "pollinations"
  | "groq"
  | "gemini"
  | "openrouter"
  | "cloudflare"
  | "zai"
  | "nvidia"
  | "custom";

/** A saved API ("connection") created in Settings: a provider type + its key. */
export interface ApiConnection {
  id: string;
  provider: ProviderId;
  name: string;
  apiKey: string;
  /** Only for the "custom" provider. */
  baseUrl?: string;
  /** Only for Cloudflare Workers AI. */
  accountId?: string;
  /** Model list fetched from the provider the last time it was refreshed. */
  models?: string[];
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  /** Model that produced an assistant message. */
  model?: string;
  error?: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  connectionId: string | null;
  model: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  systemPrompt: string;
  temperature: number;
  /** API + model used for the next new chat (the last one picked). */
  lastConnectionId: string | null;
  lastModel: string | null;
}

export interface Database {
  version: 1;
  connections: ApiConnection[];
  conversations: Conversation[];
  settings: Settings;
}

/** What the browser sends to /api/chat and /api/models. */
export interface UpstreamTarget {
  provider: ProviderId;
  apiKey?: string;
  baseUrl?: string;
  accountId?: string;
}

export interface ChatRequestBody extends UpstreamTarget {
  model: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  temperature?: number;
}
