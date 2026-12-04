"use client";

import { useEffect, useRef } from "react";
import { splitThinking } from "@/lib/chat-client";
import type { ChatMessage } from "@/lib/types";
import { RefreshIcon } from "./icons";
import { CopyButton, Markdown } from "./Markdown";

interface Props {
  messages: ChatMessage[];
  streamingId: string | null;
  onRegenerate: () => void;
}

function Thinking({ text, active }: { text: string; active: boolean }) {
  return (
    <details className="group mb-2 rounded-lg border border-zinc-200 bg-zinc-50 text-sm dark:border-zinc-800 dark:bg-zinc-900/60" open={active}>
      <summary className="cursor-pointer list-none px-3 py-1.5 text-zinc-500 select-none">
        <span className="inline-block transition-transform group-open:rotate-90">›</span>{" "}
        {active ? "Thinking…" : "Thought process"}
      </summary>
      <div className="max-h-64 overflow-y-auto border-t border-zinc-200 px-3 py-2 whitespace-pre-wrap text-zinc-500 dark:border-zinc-800">
        {text}
      </div>
    </details>
  );
}

function AssistantMessage({
  message,
  streaming,
  isLast,
  onRegenerate,
}: {
  message: ChatMessage;
  streaming: boolean;
  isLast: boolean;
  onRegenerate: () => void;
}) {
  const { thinking, answer } = splitThinking(message.content);
  const reasoning = [message.reasoning, thinking].filter(Boolean).join("\n\n");
  const waiting = streaming && !answer && !reasoning;

  return (
    <div className="group/message">
      {reasoning && <Thinking text={reasoning} active={streaming && !answer} />}
      {waiting && (
        <div className="flex gap-1 py-3" aria-label="Waiting for the answer">
          <span className="typing-dot" />
          <span className="typing-dot [animation-delay:150ms]" />
          <span className="typing-dot [animation-delay:300ms]" />
        </div>
      )}
      {answer && <Markdown content={answer} />}
      {message.error && (
        <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {message.error}
        </div>
      )}
      {!streaming && (
        <div className="mt-1 flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover/message:opacity-100">
          {answer && <CopyButton text={answer} />}
          {isLast && (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
              title="Generate the answer again"
            >
              <RefreshIcon width={14} height={14} />
              <span>{message.error ? "Retry" : "Regenerate"}</span>
            </button>
          )}
          {message.model && <span className="ml-1 truncate font-mono text-xs text-zinc-400">{message.model}</span>}
        </div>
      )}
    </div>
  );
}

export function MessageList({ messages, streamingId, onRegenerate }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const last = messages[messages.length - 1];

  // Follow the answer as it streams in, unless the user scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, last?.content, last?.reasoning]);

  return (
    <div
      ref={scrollRef}
      onScroll={(e) => {
        const el = e.currentTarget;
        stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      }}
      className="flex-1 overflow-y-auto"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
        {messages.map((message, index) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-100 px-4 py-2.5 text-[15px] leading-6 whitespace-pre-wrap dark:bg-zinc-800">
                {message.content}
              </div>
            </div>
          ) : (
            <AssistantMessage
              key={message.id}
              message={message}
              streaming={message.id === streamingId}
              isLast={index === messages.length - 1}
              onRegenerate={onRegenerate}
            />
          ),
        )}
      </div>
    </div>
  );
}
