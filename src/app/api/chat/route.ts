import { jsonError, readUpstreamError, resolveTarget, UpstreamError } from "@/lib/server/upstream";
import type { ChatRequestBody } from "@/lib/types";

// Free models can be slow to start answering; give the stream time to finish.
export const maxDuration = 60;

/**
 * Proxies a chat request to the selected provider's OpenAI-compatible
 * /chat/completions endpoint and streams the SSE response straight back.
 * Keys come from the browser (stored in its local database) and are never saved here.
 */
export async function POST(request: Request) {
  let body: ChatRequestBody;
  try {
    body = await request.json();
  } catch {
    return jsonError("The request body is not valid JSON.");
  }

  if (!body.model?.trim()) return jsonError("Choose a model first.");
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return jsonError("There is no message to send.");
  }

  let target;
  try {
    target = resolveTarget(body);
  } catch (err) {
    if (err instanceof UpstreamError) return jsonError(err.message, err.status);
    throw err;
  }

  const payload: Record<string, unknown> = {
    model: body.model.trim(),
    messages: body.messages
      .filter((m) => ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content })),
    stream: true,
  };
  if (typeof body.temperature === "number") payload.temperature = body.temperature;

  let upstream: Response;
  try {
    upstream = await fetch(`${target.baseUrl}/chat/completions`, {
      method: "POST",
      headers: target.headers,
      body: JSON.stringify(payload),
      signal: request.signal,
    });
  } catch (err) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return jsonError(`Could not reach ${target.def.name}: ${(err as Error).message}`, 502);
  }

  if (!upstream.ok || !upstream.body) {
    return jsonError(await readUpstreamError(upstream), upstream.status >= 400 ? upstream.status : 502);
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
