"use client";

import { useEffect, useRef, useState } from "react";
import { fetchModels, modelsFor } from "@/lib/chat-client";
import { db, deleteConnection, newId, saveConnection, updateSettings, useDb } from "@/lib/db";
import { PROVIDER_LIST, PROVIDERS } from "@/lib/providers";
import type { ApiConnection, ProviderId } from "@/lib/types";
import { CloseIcon, EditIcon, ExternalIcon, PlusIcon, TrashIcon } from "./icons";

type Tab = "apis" | "chat" | "data";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-500";
const buttonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800";
const primaryButtonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300";

function maskKey(key: string) {
  if (!key) return "no key";
  return key.length <= 8 ? "••••" : `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

// ---------------- API form ----------------

function ApiForm({ initial, onDone }: { initial: ApiConnection | null; onDone: (saved?: ApiConnection) => void }) {
  const [provider, setProvider] = useState<ProviderId>(initial?.provider ?? "groq");
  const [name, setName] = useState(initial?.name ?? PROVIDERS.groq.name);
  const [nameTouched, setNameTouched] = useState(!!initial);
  const [apiKey, setApiKey] = useState(initial?.apiKey ?? "");
  const [showKey, setShowKey] = useState(false);
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? "");
  const [accountId, setAccountId] = useState(initial?.accountId ?? "");
  const [status, setStatus] = useState<{ kind: "ok" | "error" | "busy"; text: string } | null>(null);

  const def = PROVIDERS[provider];

  function draft(): ApiConnection {
    return {
      id: initial?.id ?? newId(),
      provider,
      name: name.trim() || def.name,
      apiKey: apiKey.trim(),
      baseUrl: def.needsBaseUrl ? baseUrl.trim() : undefined,
      accountId: def.needsAccountId ? accountId.trim() : undefined,
      // Keep the cached model list only if nothing about the endpoint changed.
      models:
        initial &&
        initial.provider === provider &&
        initial.apiKey === apiKey.trim() &&
        initial.baseUrl === (def.needsBaseUrl ? baseUrl.trim() : undefined) &&
        initial.accountId === (def.needsAccountId ? accountId.trim() : undefined)
          ? initial.models
          : undefined,
      createdAt: initial?.createdAt ?? Date.now(),
    };
  }

  function validate(): string | null {
    if (def.keyRequired && !apiKey.trim()) return "Enter the API key.";
    if (def.needsBaseUrl && !baseUrl.trim()) return "Enter the base URL.";
    if (def.needsAccountId && !accountId.trim()) return "Enter your Cloudflare account ID.";
    return null;
  }

  async function testAndSave() {
    const problem = validate();
    if (problem) return setStatus({ kind: "error", text: problem });
    const connection = draft();
    setStatus({ kind: "busy", text: "Testing connection…" });
    try {
      const models = await fetchModels(connection);
      const saved = { ...connection, models: models.length ? models : undefined };
      saveConnection(saved);
      setStatus({ kind: "ok", text: `Connected. ${models.length} chat model${models.length === 1 ? "" : "s"} available.` });
      setTimeout(() => onDone(saved), 700);
    } catch (err) {
      setStatus({ kind: "error", text: (err as Error).message });
    }
  }

  function saveOnly() {
    const problem = validate();
    if (problem) return setStatus({ kind: "error", text: problem });
    const connection = draft();
    saveConnection(connection);
    onDone(connection);
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h3 className="font-semibold">{initial ? "Edit API" : "Add an API"}</h3>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">API type</span>
        <select
          value={provider}
          onChange={(e) => {
            const next = e.target.value as ProviderId;
            setProvider(next);
            if (!nameTouched) setName(PROVIDERS[next].name);
            setStatus(null);
          }}
          className={inputClass}
        >
          {PROVIDER_LIST.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <span className="text-xs text-zinc-500">
          {def.freeNote}{" "}
          {def.keyUrl && (
            <a href={def.keyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-blue-600 hover:underline dark:text-blue-400">
              Get a free key <ExternalIcon width={12} height={12} />
            </a>
          )}
        </span>
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Name</span>
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameTouched(true);
          }}
          className={inputClass}
          placeholder={def.name}
        />
      </label>

      {def.needsBaseUrl && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Base URL</span>
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className={inputClass} placeholder="http://localhost:11434/v1" />
          <span className="text-xs text-zinc-500">
            The URL before <code>/chat/completions</code>.
          </span>
        </label>
      )}

      {def.needsAccountId && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Account ID</span>
          <input value={accountId} onChange={(e) => setAccountId(e.target.value)} className={`${inputClass} font-mono`} placeholder="32-character ID from the Cloudflare dashboard" />
        </label>
      )}

      {(def.keyRequired || def.needsBaseUrl) && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">API key{def.keyRequired ? "" : " (optional)"}</span>
          <div className="flex gap-2">
            <input
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className={`${inputClass} font-mono`}
              placeholder={def.keyPlaceholder ?? "Paste your key"}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" onClick={() => setShowKey((s) => !s)} className={buttonClass}>
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
        </label>
      )}

      {status && (
        <p
          className={`text-sm ${
            status.kind === "error" ? "text-red-600 dark:text-red-400" : status.kind === "ok" ? "text-green-700 dark:text-green-400" : "text-zinc-500"
          }`}
        >
          {status.text}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => onDone()} className={buttonClass}>
          Cancel
        </button>
        <button type="button" onClick={saveOnly} className={buttonClass} disabled={status?.kind === "busy"}>
          Save without testing
        </button>
        <button type="button" onClick={testAndSave} className={primaryButtonClass} disabled={status?.kind === "busy"}>
          Test & save
        </button>
      </div>
    </div>
  );
}

// ---------------- Tabs ----------------

function ApisTab() {
  const { connections } = useDb();
  const [editing, setEditing] = useState<ApiConnection | "new" | null>(connections.length <= 1 ? "new" : null);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-500">
        Save the APIs you want to use. Every API type here has a free tier. Keys are stored only in this browser and are
        sent only to their own provider. Switch API and model at any time from the chat box.
      </p>

      <ul className="flex flex-col gap-2">
        {connections.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{c.name}</div>
              <div className="truncate text-xs text-zinc-500">
                {[
                  PROVIDERS[c.provider]?.name !== c.name ? (PROVIDERS[c.provider]?.name ?? c.provider) : null,
                  PROVIDERS[c.provider]?.keyRequired || c.apiKey ? maskKey(c.apiKey) : null,
                  c.models?.length ? `${c.models.length} model${c.models.length === 1 ? "" : "s"}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Ready to use"}
              </div>
            </div>
            <button type="button" onClick={() => setEditing(c)} className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Edit">
              <EditIcon width={16} height={16} />
            </button>
            <button
              type="button"
              onClick={() => window.confirm(`Delete the API “${c.name}”?`) && deleteConnection(c.id)}
              className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
              title="Delete"
            >
              <TrashIcon width={16} height={16} />
            </button>
          </li>
        ))}
      </ul>

      {editing ? (
        <ApiForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          onDone={(saved) => {
            // A newly added API becomes the one used for the next chat.
            if (editing === "new" && saved) {
              updateSettings({ lastConnectionId: saved.id, lastModel: modelsFor(saved)[0] ?? null });
            }
            setEditing(null);
          }}
        />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className={`${buttonClass} self-start`}>
          <PlusIcon width={16} height={16} /> Add API
        </button>
      )}
    </div>
  );
}

function ChatTab() {
  const { settings } = useDb();
  return (
    <div className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">System prompt</span>
        <textarea
          value={settings.systemPrompt}
          onChange={(e) => updateSettings({ systemPrompt: e.target.value })}
          rows={5}
          className={`${inputClass} resize-y`}
          placeholder="Instructions the AI follows in every chat"
        />
        <span className="text-xs text-zinc-500">Sent at the start of every conversation. Leave empty for none.</span>
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Temperature: {settings.temperature.toFixed(1)}</span>
        <input
          type="range"
          min={0}
          max={2}
          step={0.1}
          value={settings.temperature}
          onChange={(e) => updateSettings({ temperature: Number(e.target.value) })}
          className="accent-zinc-900 dark:accent-zinc-100"
        />
        <span className="text-xs text-zinc-500">Lower is more focused and predictable; higher is more creative.</span>
      </label>
    </div>
  );
}

function DataTab() {
  const { conversations } = useDb();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  function exportData() {
    const blob = new Blob([db.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chatbot-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importData(file: File) {
    try {
      db.importJson(await file.text());
      setMessage("Backup restored.");
    } catch {
      setMessage("That file is not a valid backup.");
    }
  }

  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="text-zinc-500">
        Everything (saved APIs, keys, chats and settings) lives in this browser&apos;s local storage. There is no server
        database. Use a backup file to move your data to another browser. The backup contains your API keys, so keep it private.
      </p>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={exportData} className={buttonClass}>
          Download backup
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className={buttonClass}>
          Restore backup…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && window.confirm("Replace all current data with this backup?")) void importData(file);
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <button
          type="button"
          disabled={conversations.length === 0}
          onClick={() => {
            if (window.confirm(`Delete all ${conversations.length} chats? This cannot be undone.`)) {
              db.update((d) => ({ ...d, conversations: [] }));
              setMessage("All chats deleted.");
            }
          }}
          className={`${buttonClass} text-red-600 dark:text-red-400`}
        >
          Delete all chats
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Delete all chats, saved APIs, keys and settings? This cannot be undone.")) {
              db.reset();
              setMessage("Everything was reset.");
            }
          }}
          className={`${buttonClass} text-red-600 dark:text-red-400`}
        >
          Reset everything
        </button>
      </div>

      {message && <p className="text-zinc-600 dark:text-zinc-300">{message}</p>}
    </div>
  );
}

// ---------------- Modal ----------------

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("apis");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tabs: { id: Tab; label: string }[] = [
    { id: "apis", label: "APIs & keys" },
    { id: "chat", label: "Chat" },
    { id: "data", label: "Data" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Settings" className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl dark:bg-zinc-950">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
          <h2 className="text-lg font-semibold">Settings</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800" title="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="flex gap-1 border-b border-zinc-200 px-3 dark:border-zinc-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium ${
                tab === t.id ? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="overflow-y-auto p-5">
          {tab === "apis" && <ApisTab />}
          {tab === "chat" && <ChatTab />}
          {tab === "data" && <DataTab />}
        </div>
      </div>
    </div>
  );
}
