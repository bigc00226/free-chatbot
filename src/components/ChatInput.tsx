"use client";

import { useRef, useState } from "react";
import type { ApiConnection } from "@/lib/types";
import { ChevronDownIcon, SendIcon, StopIcon } from "./icons";
import { ModelPicker } from "./ModelPicker";

interface Props {
  connections: ApiConnection[];
  connectionId: string | null;
  model: string | null;
  busy: boolean;
  onSelectConnection: (id: string) => void;
  onSelectModel: (model: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onOpenSettings: () => void;
}

const ADD_API = "__add_api__";

export function ChatInput(props: Props) {
  const { connections, connectionId, model, busy } = props;
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const connection = connections.find((c) => c.id === connectionId);
  const canSend = text.trim().length > 0 && !!connection && !!model && !busy;

  function autosize() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }

  function submit() {
    if (!canSend) return;
    props.onSend(text.trim());
    setText("");
    requestAnimationFrame(autosize);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-3 sm:px-4 sm:pb-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="rounded-2xl border border-zinc-300 bg-white shadow-sm focus-within:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-zinc-500"
      >
        <textarea
          ref={textareaRef}
          value={text}
          rows={1}
          onChange={(e) => {
            setText(e.target.value);
            autosize();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={connection ? "Message the AI…" : "Add an API in Settings to start chatting"}
          title="Enter to send, Shift+Enter for a new line"
          className="block max-h-60 w-full resize-none bg-transparent px-4 pt-3 pb-1 text-[15px] leading-6 outline-none placeholder:text-zinc-400"
        />

        <div className="flex items-center gap-1 px-2 pb-2">
          <div className="relative min-w-0">
            <select
              value={connectionId ?? ""}
              onChange={(e) => {
                if (e.target.value === ADD_API) props.onOpenSettings();
                else props.onSelectConnection(e.target.value);
              }}
              className="max-w-[11rem] cursor-pointer appearance-none truncate rounded-lg bg-transparent py-1.5 pr-6 pl-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              title="Choose API"
            >
              {!connection && <option value="">Choose API</option>}
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={ADD_API}>+ Add API…</option>
            </select>
            <ChevronDownIcon width={14} height={14} className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-zinc-500" />
          </div>

          <span className="text-zinc-300 dark:text-zinc-600">/</span>

          <ModelPicker connection={connection} value={model} onChange={props.onSelectModel} />

          <div className="ml-auto">
            {busy ? (
              <button
                type="button"
                onClick={props.onStop}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                title="Stop"
              >
                <StopIcon width={16} height={16} />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-900 text-white hover:bg-zinc-700 disabled:bg-zinc-300 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:disabled:bg-zinc-700 dark:disabled:text-zinc-500"
                title="Send"
              >
                <SendIcon width={18} height={18} />
              </button>
            )}
          </div>
        </div>
      </form>
      <p className="mt-2 text-center text-xs text-zinc-400">
        Free APIs have rate limits and can make mistakes. Chats and keys are stored only in this browser.
      </p>
    </div>
  );
}
