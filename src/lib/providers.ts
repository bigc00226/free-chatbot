import type { ProviderId } from "./types";

/**
 * How the model list for a provider is fetched:
 * - openai:          GET {baseUrl}/models (OpenAI format)
 * - openrouter-free: OpenRouter's public list, filtered to free models
 * - pollinations:    Pollinations' own /models list
 * - cloudflare:      Cloudflare's model search API (text generation only)
 * - none:            no list endpoint we trust; use the curated defaults
 */
export type ModelsMode = "openai" | "openrouter-free" | "pollinations" | "cloudflare" | "none";

export interface ProviderDef {
  id: ProviderId;
  name: string;
  /** One-line summary of the free tier, shown in Settings. */
  freeNote: string;
  /** OpenAI-compatible base URL without trailing slash ({accountId} is substituted). */
  baseUrl: string;
  keyRequired: boolean;
  keyUrl?: string;
  keyPlaceholder?: string;
  needsBaseUrl?: boolean;
  needsAccountId?: boolean;
  modelsMode: ModelsMode;
  /** The model list does not check the key, so "Test" sends a 1-token chat request instead. */
  verifyKeyWithChat?: boolean;
  /** Fallback models when the list cannot be fetched (free models only). */
  defaultModels: string[];
}

export const PROVIDERS: Record<ProviderId, ProviderDef> = {
  pollinations: {
    id: "pollinations",
    name: "Pollinations (no key)",
    freeNote: "Works with no key and no sign-up. Rate-limited per IP: about one request every 15–20 s.",
    baseUrl: "https://text.pollinations.ai/v1",
    keyRequired: false,
    modelsMode: "pollinations",
    defaultModels: ["openai-fast"],
  },
  groq: {
    id: "groq",
    name: "Groq",
    freeNote: "Free key, no card. Very fast. About 30 requests/min and 1,000/day per model.",
    baseUrl: "https://api.groq.com/openai/v1",
    keyRequired: true,
    keyUrl: "https://console.groq.com/keys",
    keyPlaceholder: "gsk_…",
    modelsMode: "openai",
    defaultModels: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.6-27b", "groq/compound", "groq/compound-mini"],
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    freeNote: "Free key from Google AI Studio, no card. Each project's limits are shown in AI Studio.",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyRequired: true,
    keyUrl: "https://aistudio.google.com/apikey",
    keyPlaceholder: "AIza…",
    modelsMode: "openai",
    defaultModels: ["gemini-flash-latest", "gemini-flash-lite-latest"],
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter (free models)",
    freeNote: "Free key, no card. Only “:free” models are listed. About 20 requests/min and 50/day.",
    baseUrl: "https://openrouter.ai/api/v1",
    keyRequired: true,
    keyUrl: "https://openrouter.ai/keys",
    keyPlaceholder: "sk-or-…",
    modelsMode: "openrouter-free",
    defaultModels: ["openrouter/free", "google/gemma-4-31b-it:free", "nvidia/nemotron-3-ultra-550b-a55b:free"],
  },
  cloudflare: {
    id: "cloudflare",
    name: "Cloudflare Workers AI",
    freeNote: "Free Cloudflare account, no card. 10,000 “neurons”/day. Needs an API token and your account ID.",
    baseUrl: "https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1",
    keyRequired: true,
    keyUrl: "https://dash.cloudflare.com/profile/api-tokens",
    keyPlaceholder: "Cloudflare API token (Workers AI permission)",
    needsAccountId: true,
    modelsMode: "cloudflare",
    defaultModels: [
      "@cf/openai/gpt-oss-120b",
      "@cf/openai/gpt-oss-20b",
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      "@cf/meta/llama-3.1-8b-instruct",
    ],
  },
  zai: {
    id: "zai",
    name: "Z.ai (GLM Flash)",
    freeNote: "Free key. The GLM “Flash” models are free to use.",
    baseUrl: "https://api.z.ai/api/paas/v4",
    keyRequired: true,
    keyUrl: "https://z.ai/manage-apikey/apikey-list",
    modelsMode: "none",
    verifyKeyWithChat: true,
    defaultModels: ["glm-4.7-flash", "glm-4.5-flash"],
  },
  nvidia: {
    id: "nvidia",
    name: "NVIDIA NIM",
    freeNote: "Free key with the NVIDIA Developer Program. For prototyping only. About 40 requests/min.",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    keyRequired: true,
    keyUrl: "https://build.nvidia.com/settings/api-keys",
    keyPlaceholder: "nvapi-…",
    modelsMode: "openai",
    verifyKeyWithChat: true,
    defaultModels: ["nvidia/nemotron-3.5-lightning-30b-a3b", "moonshotai/kimi-k3.1-pro", "z-ai/glm-5.3-flash"],
  },
  custom: {
    id: "custom",
    name: "Custom (OpenAI-compatible)",
    freeNote: "Any OpenAI-compatible server, such as a local Ollama or LM Studio (local servers only work when you run the app on your own computer).",
    baseUrl: "",
    keyRequired: false,
    needsBaseUrl: true,
    modelsMode: "openai",
    defaultModels: [],
  },
};

export const PROVIDER_LIST: ProviderDef[] = Object.values(PROVIDERS);

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && value in PROVIDERS;
}

/** Hides embedding, speech, image, safety and other models that cannot chat. */
const NON_CHAT_MODEL =
  /(embed|whisper|tts|speech|transcri|imagen|veo|lyria|aqa|moderation|guard|safety|rerank|retriever|dall-e|nvclip|detector|calibration|gliner|pii|image-generation)/i;

export function isChatModel(id: string): boolean {
  return !NON_CHAT_MODEL.test(id);
}
