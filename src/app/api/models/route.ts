import { isChatModel } from "@/lib/providers";
import { jsonError, readUpstreamError, resolveTarget, UpstreamError } from "@/lib/server/upstream";
import type { UpstreamTarget } from "@/lib/types";

interface OpenAIModelList {
  data?: { id: string }[];
}

interface OpenRouterModel {
  id: string;
  pricing?: { prompt?: string; completion?: string };
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
}

/** Returns the chat models a saved API can use. POST so keys never appear in URLs or logs. */
export async function POST(request: Request) {
  let body: UpstreamTarget;
  try {
    body = await request.json();
  } catch {
    return jsonError("The request body is not valid JSON.");
  }

  let target;
  try {
    target = resolveTarget(body);
  } catch (err) {
    if (err instanceof UpstreamError) return jsonError(err.message, err.status);
    throw err;
  }

  const { def, baseUrl, headers, accountId } = target;
  let models: string[];

  try {
    if (def.verifyKeyWithChat) {
      const check = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ model: def.defaultModels[0], messages: [{ role: "user", content: "hi" }], max_tokens: 1 }),
      });
      // Only a rejected key fails the test; a busy or renamed model should not block saving.
      if (check.status === 401 || check.status === 403) return jsonError(await readUpstreamError(check), check.status);
    }

    switch (def.modelsMode) {
      case "none":
        models = def.defaultModels;
        break;

      case "pollinations": {
        const res = await fetch("https://text.pollinations.ai/models");
        if (!res.ok) return jsonError(await readUpstreamError(res), 502);
        const list = (await res.json()) as { name: string; output_modalities?: string[] }[];
        models = list.filter((m) => !m.output_modalities || m.output_modalities.includes("text")).map((m) => m.name);
        break;
      }

      case "openrouter-free": {
        // The model list is public, so check the key separately to make "Test" meaningful.
        const keyRes = await fetch("https://openrouter.ai/api/v1/key", { headers });
        if (!keyRes.ok) return jsonError(await readUpstreamError(keyRes), keyRes.status);
        const res = await fetch("https://openrouter.ai/api/v1/models");
        if (!res.ok) return jsonError(await readUpstreamError(res), 502);
        const list = ((await res.json()) as { data: OpenRouterModel[] }).data;
        models = list
          .filter((m) => m.id.endsWith(":free") || (m.pricing?.prompt === "0" && m.pricing?.completion === "0"))
          .filter((m) => !m.architecture?.output_modalities || m.architecture.output_modalities.includes("text"))
          .map((m) => m.id);
        break;
      }

      case "cloudflare": {
        const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search?task=Text%20Generation&per_page=100`;
        const res = await fetch(url, { headers });
        if (!res.ok) return jsonError(await readUpstreamError(res), res.status);
        const list = (await res.json()) as { result?: { name: string }[] };
        models = (list.result ?? []).map((m) => m.name);
        break;
      }

      case "openai":
      default: {
        const res = await fetch(`${baseUrl}/models`, { headers });
        if (!res.ok) return jsonError(await readUpstreamError(res), res.status);
        const list = (await res.json()) as OpenAIModelList;
        models = (list.data ?? []).map((m) => m.id.replace(/^models\//, ""));
        break;
      }
    }
  } catch (err) {
    return jsonError(`Could not reach ${def.name}: ${(err as Error).message}`, 502);
  }

  const unique = [...new Set(models.filter((id) => id && isChatModel(id)))].sort((a, b) => a.localeCompare(b));
  return Response.json({ models: unique });
}
