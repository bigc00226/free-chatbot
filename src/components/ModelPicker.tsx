"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchModels, modelsFor } from "@/lib/chat-client";
import { saveConnection } from "@/lib/db";
import type { ApiConnection } from "@/lib/types";
import { CheckIcon, ChevronDownIcon, RefreshIcon } from "./icons";

interface Props {
  connection: ApiConnection | undefined;
  value: string | null;
  onChange: (model: string) => void;
}

export function ModelPicker({ connection, value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const models = modelsFor(connection);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
  }, [models, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function refresh() {
    if (!connection) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchModels(connection);
      saveConnection({ ...connection, models: list });
      if (list.length === 0) setError("The provider returned no chat models.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    const next = !open;
    setOpen(next);
    setQuery("");
    setError(null);
    if (next) {
      // Fetch the live list the first time this API's picker is opened.
      if (connection && !connection.models) void refresh();
      setTimeout(() => searchRef.current?.focus(), 0);
    }
  }

  function choose(model: string) {
    onChange(model);
    setOpen(false);
  }

  const custom = query.trim();
  const showCustom = custom.length > 0 && !models.includes(custom);

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        onClick={toggle}
        disabled={!connection}
        className="flex max-w-[16rem] items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800"
        title="Choose model"
      >
        <span className="truncate">{value || "Choose model"}</span>
        <ChevronDownIcon width={14} height={14} className="shrink-0" />
      </button>

      {open && connection && (
        <div className="absolute bottom-full left-0 z-30 mb-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
          <div className="flex items-center gap-1 border-b border-zinc-200 p-2 dark:border-zinc-700">
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (filtered[0]) choose(filtered[0]);
                  else if (custom) choose(custom);
                }
              }}
              placeholder="Search or type a model ID…"
              className="min-w-0 flex-1 rounded-md bg-zinc-100 px-2 py-1.5 text-sm outline-none dark:bg-zinc-800"
            />
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              title="Reload the model list from the provider"
            >
              <RefreshIcon width={16} height={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>

          {error && <p className="border-b border-zinc-200 px-3 py-2 text-xs text-red-600 dark:border-zinc-700 dark:text-red-400">{error}</p>}

          <ul className="max-h-72 overflow-y-auto p-1">
            {showCustom && (
              <li>
                <button
                  type="button"
                  onClick={() => choose(custom)}
                  className="w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Use custom model <span className="font-mono">“{custom}”</span>
                </button>
              </li>
            )}
            {filtered.map((model) => (
              <li key={model}>
                <button
                  type="button"
                  onClick={() => choose(model)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <span className="w-4 shrink-0">{model === value && <CheckIcon width={14} height={14} />}</span>
                  <span className="truncate font-mono text-[13px]">{model}</span>
                </button>
              </li>
            ))}
            {!loading && filtered.length === 0 && !showCustom && (
              <li className="px-3 py-2 text-sm text-zinc-500">No models. Type a model ID above to use it.</li>
            )}
            {loading && models.length === 0 && <li className="px-3 py-2 text-sm text-zinc-500">Loading models…</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
