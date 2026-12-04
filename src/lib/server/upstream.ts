import { PROVIDERS, isProviderId, type ProviderDef } from "@/lib/providers";
import type { UpstreamTarget } from "@/lib/types";

export class UpstreamError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface ResolvedTarget {
  def: ProviderDef;
  baseUrl: string;
  headers: Record<string, string>;
  accountId?: string;
}

const PRIVATE_HOST =
  /^(localhost|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|\[?f[cd][0-9a-f]{2}:.*|.*\.local|.*\.internal)$/i;

function checkCustomBaseUrl(raw: string | undefined): string {
  if (!raw?.trim()) throw new UpstreamError("Enter a base URL for the custom API.");
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UpstreamError("The custom base URL is not a valid URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new UpstreamError("The custom base URL must start with http:// or https://.");
  }
  // On Vercel, refuse private addresses so the deployed proxy cannot reach internal hosts.
  if (process.env.VERCEL && PRIVATE_HOST.test(url.hostname)) {
    throw new UpstreamError(
      "Local and private addresses only work when you run the app on your own computer, not on Vercel.",
    );
  }
  return url.toString().replace(/\/+$/, "");
}

export function resolveTarget(input: UpstreamTarget): ResolvedTarget {
  if (!isProviderId(input.provider)) throw new UpstreamError("Unknown API type.");
  const def = PROVIDERS[input.provider];
  const apiKey = input.apiKey?.trim() ?? "";

  if (def.keyRequired && !apiKey) {
    throw new UpstreamError(`${def.name} needs an API key. Add it in Settings.`);
  }

  let baseUrl = def.baseUrl;
  let accountId: string | undefined;

  if (def.needsBaseUrl) baseUrl = checkCustomBaseUrl(input.baseUrl);

  if (def.needsAccountId) {
    accountId = input.accountId?.trim() ?? "";
    if (!/^[a-f0-9]{32}$/i.test(accountId)) {
      throw new UpstreamError("Enter your 32-character Cloudflare account ID in Settings.");
    }
    baseUrl = baseUrl.replace("{accountId}", accountId);
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  if (def.id === "openrouter") headers["X-Title"] = "Free AI Chatbot";

  return { def, baseUrl, headers, accountId };
}

/** Pulls a readable message out of a provider's error response. */
export async function readUpstreamError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  let message = "";
  try {
    const data = JSON.parse(text);
    const candidate = Array.isArray(data) ? data[0] : data;
    message =
      candidate?.error?.message ??
      (typeof candidate?.error === "string" ? candidate.error : "") ??
      "";
    if (!message) message = candidate?.message ?? candidate?.errors?.[0]?.message ?? candidate?.detail ?? "";
  } catch {
    message = text.slice(0, 300);
  }
  const hint =
    res.status === 401 || res.status === 403
      ? " Check the API key in Settings."
      : res.status === 429
        ? " You hit the free tier's rate limit. Wait a little or switch to another API/model."
        : "";
  const detail = String(message).trim().replace(/\.+$/, "");
  return `${res.status} ${res.statusText || "Error"}${detail ? `: ${detail}` : ""}.${hint}`;
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
