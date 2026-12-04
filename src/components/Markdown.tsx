"use client";

import { memo, useState, type ComponentPropsWithoutRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckIcon, CopyIcon } from "./icons";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard can be blocked (e.g. plain http on a LAN address); nothing else to do.
        }
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
      title={label}
    >
      {copied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

function Pre({ children, ...props }: ComponentPropsWithoutRef<"pre">) {
  // react-markdown renders <pre><code class="language-x">…</code></pre>
  const codeElement = children as { props?: { className?: string; children?: unknown } };
  const language = codeElement?.props?.className?.replace("language-", "") ?? "";
  const text = String(codeElement?.props?.children ?? "").replace(/\n$/, "");
  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{language || "code"}</span>
        <CopyButton text={text} />
      </div>
      <pre {...props}>{children}</pre>
    </div>
  );
}

function Link(props: ComponentPropsWithoutRef<"a">) {
  return <a {...props} target="_blank" rel="noopener noreferrer" />;
}

export const Markdown = memo(function Markdown({ content }: { content: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ pre: Pre, a: Link }}>
        {content}
      </ReactMarkdown>
    </div>
  );
});
