"use client";

import { useCallback, useRef, useState } from "react";
import { modelsFor, streamChat, targetOf } from "@/lib/chat-client";
import { appendMessage, createConversation, createMessage, db, updateConversation, updateSettings, useDb } from "@/lib/db";
import { PROVIDERS } from "@/lib/providers";
import type { ApiConnection, ChatMessage, ChatRequestBody } from "@/lib/types";
import { ChatInput } from "./ChatInput";
import { MenuIcon, PlusIcon } from "./icons";
import { MessageList } from "./MessageList";
import { SettingsModal } from "./SettingsModal";
import { Sidebar } from "./Sidebar";

const SUGGESTIONS = [
  "Explain how the internet works in simple terms",
  "Write a short poem about the ocean",
  "Give me 5 ideas for a weekend project",
  "Help me write a polite email asking for a deadline extension",
];

function titleFrom(text: string) {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 60 ? `${line.slice(0, 57)}…` : line || "New chat";
}

/** Picks a usable API + model, falling back to the first saved API when the stored one is gone. */
function resolveSelection(connections: ApiConnection[], connectionId: string | null, model: string | null) {
  const connection = connections.find((c) => c.id === connectionId) ?? connections[0];
  if (!connection) return { connection: undefined, model: null };
  const chosen = connection.id === connectionId && model ? model : (modelsFor(connection)[0] ?? null);
  return { connection, model: chosen };
}

export function ChatApp() {
  const { connections, conversations, settings } = useDb();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const selection = active
    ? resolveSelection(connections, active.connectionId, active.model)
    : resolveSelection(connections, settings.lastConnectionId, settings.lastModel);

  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  function setSelection(connectionId: string, model: string | null) {
    updateSettings({ lastConnectionId: connectionId, lastModel: model });
    if (active) updateConversation(active.id, (c) => ({ ...c, connectionId, model }));
  }

  function selectConnection(id: string) {
    const connection = connections.find((c) => c.id === id);
    if (!connection) return;
    const available = modelsFor(connection);
    const keep = selection.model && available.includes(selection.model) ? selection.model : (available[0] ?? null);
    setSelection(id, keep);
  }

  function selectModel(model: string) {
    if (selection.connection) setSelection(selection.connection.id, model);
  }

  /** Streams a new assistant reply into a conversation, based on its messages so far. */
  async function generate(conversationId: string, connection: ApiConnection, model: string) {
    const conversation = db.get().conversations.find((c) => c.id === conversationId);
    if (!conversation) return;

    const history = conversation.messages
      .filter((m) => !m.error && m.content.trim())
      .map((m) => ({ role: m.role, content: m.content }));
    const system = settings.systemPrompt.trim();
    const body: ChatRequestBody = {
      ...targetOf(connection),
      model,
      temperature: settings.temperature,
      messages: system ? [{ role: "system", content: system }, ...history] : history,
    };

    const assistant = createMessage("assistant", "", model);
    appendMessage(conversationId, assistant);

    const patchAssistant = (patch: (m: ChatMessage) => ChatMessage) =>
      updateConversation(conversationId, (c) => ({
        ...c,
        messages: c.messages.map((m) => (m.id === assistant.id ? patch(m) : m)),
      }));

    const controller = new AbortController();
    abortRef.current = controller;
    setStreamingId(assistant.id);

    try {
      await streamChat(
        body,
        {
          onDelta: ({ content, reasoning }) =>
            patchAssistant((m) => ({
              ...m,
              content: content ? m.content + content : m.content,
              reasoning: reasoning ? (m.reasoning ?? "") + reasoning : m.reasoning,
            })),
        },
        controller.signal,
      );
      const finished = db.get().conversations.find((c) => c.id === conversationId)?.messages.find((m) => m.id === assistant.id);
      if (finished && !finished.content.trim()) {
        patchAssistant((m) => ({ ...m, error: "The model returned an empty answer. Try again or pick another model." }));
      }
    } catch (err) {
      if (controller.signal.aborted) {
        patchAssistant((m) => (m.content.trim() ? m : { ...m, error: "Stopped." }));
      } else {
        const message = (err as Error).message || "Something went wrong.";
        patchAssistant((m) => ({ ...m, error: message }));
      }
    } finally {
      abortRef.current = null;
      setStreamingId(null);
    }
  }

  function send(text: string) {
    const { connection, model } = selection;
    if (!connection || !model) {
      setSettingsOpen(true);
      return;
    }

    const userMessage = createMessage("user", text);
    let conversationId = active?.id;

    if (!conversationId) {
      const conversation = createConversation(titleFrom(text), userMessage, connection.id, model);
      conversationId = conversation.id;
      db.update((d) => ({ ...d, conversations: [conversation, ...d.conversations] }));
      setActiveId(conversation.id);
    } else {
      appendMessage(conversationId, userMessage);
    }

    void generate(conversationId, connection, model);
  }

  function regenerate() {
    const { connection, model } = selection;
    if (!active || !connection || !model || streamingId) return;
    const last = active.messages[active.messages.length - 1];
    if (last?.role === "assistant") {
      updateConversation(active.id, (c) => ({ ...c, messages: c.messages.slice(0, -1) }));
    }
    void generate(active.id, connection, model);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function newChat() {
    setActiveId(null);
    setSidebarOpen(false);
  }

  function deleteConversation(id: string) {
    if (streamingId && active?.id === id) stop();
    db.update((d) => ({ ...d, conversations: d.conversations.filter((c) => c.id !== id) }));
    if (activeId === id) setActiveId(null);
  }

  const providerName = selection.connection ? PROVIDERS[selection.connection.provider]?.name : null;
  const onlyKeyless = connections.every((c) => c.provider === "pollinations");

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Sidebar
        conversations={conversations}
        activeId={active?.id ?? null}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelect={(id) => {
          setActiveId(id);
          setSidebarOpen(false);
        }}
        onNew={newChat}
        onDelete={deleteConversation}
        onOpenSettings={() => {
          setSettingsOpen(true);
          setSidebarOpen(false);
        }}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 px-3 dark:border-zinc-800">
          <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 md:hidden dark:text-zinc-300 dark:hover:bg-zinc-800" title="Open sidebar">
            <MenuIcon />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{active?.title ?? "New chat"}</h1>
          <button type="button" onClick={newChat} className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 md:hidden dark:text-zinc-300 dark:hover:bg-zinc-800" title="New chat">
            <PlusIcon />
          </button>
        </header>

        {active && active.messages.length > 0 ? (
          <MessageList messages={active.messages} streamingId={streamingId} onRegenerate={regenerate} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
            <h2 className="text-center text-2xl font-semibold sm:text-3xl">What can I help with?</h2>
            <p className="mt-2 text-center text-sm text-zinc-500">
              {selection.connection ? (
                <>
                  Using <span className="font-medium text-zinc-700 dark:text-zinc-300">{providerName}</span>
                  {selection.model && (
                    <>
                      {" "}· <span className="font-mono">{selection.model}</span>
                    </>
                  )}
                </>
              ) : (
                "Add a free API in Settings to start."
              )}
            </p>
            {onlyKeyless && (
              <p className="mt-3 max-w-md text-center text-xs text-zinc-500">
                Pollinations works with no key but is slow and rate-limited. For faster answers,{" "}
                <button type="button" onClick={() => setSettingsOpen(true)} className="font-medium text-blue-600 hover:underline dark:text-blue-400">
                  add a free Groq, Gemini or OpenRouter key
                </button>
                .
              </p>
            )}
            <div className="mt-8 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!!streamingId || !selection.connection}
                  onClick={() => send(s)}
                  className="rounded-xl border border-zinc-200 px-4 py-3 text-left text-sm text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <ChatInput
          connections={connections}
          connectionId={selection.connection?.id ?? null}
          model={selection.model}
          busy={!!streamingId}
          onSelectConnection={selectConnection}
          onSelectModel={selectModel}
          onSend={send}
          onStop={stop}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      </main>

      {settingsOpen && <SettingsModal onClose={closeSettings} />}
    </div>
  );
}
