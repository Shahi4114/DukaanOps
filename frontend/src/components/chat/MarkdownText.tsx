"use client";

import { Fragment, useState } from "react";

/**
 * A small renderer for the markdown an AI reply usually contains:
 * fenced code blocks, inline `code`, **bold**, _italic_, > quotes and lists.
 * Swap for react-markdown later if you need full markdown.
 */
export default function MarkdownText({ text }: { text: string }) {
  const parts = text.split(/(```[\s\S]*?(?:```|$))/g);

  return (
    <div className="space-y-3 text-[14px] leading-relaxed text-white/90">
      {parts.map((part, i) =>
        part.startsWith("```") ? (
          <CodeBlock key={i} raw={part} />
        ) : (
          <Blocks key={i} text={part} />
        ),
      )}
    </div>
  );
}

function CodeBlock({ raw }: { raw: string }) {
  const [copied, setCopied] = useState(false);
  const body = raw.replace(/^```/, "").replace(/```$/, "");
  const newline = body.indexOf("\n");
  const lang = newline === -1 ? "" : body.slice(0, newline).trim();
  const code = newline === -1 ? body : body.slice(newline + 1).replace(/\n$/, "");

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#1a1a1e] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/[0.06] text-[11px] text-white/40">
        <span>{lang || "code"}</span>
        <button onClick={copy} className="hover:text-white/80 transition-colors">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[13px] font-mono text-white/85">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Blocks({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());

  return (
    <>
      {paragraphs.map((p, i) => {
        const lines = p.split("\n");

        if (lines.every((l) => l.startsWith(">"))) {
          return (
            <blockquote key={i} className="border-l-2 border-white/20 pl-3 text-white/60">
              {lines.map((l, j) => (
                <p key={j}><Inline text={l.replace(/^>\s?/, "")} /></p>
              ))}
            </blockquote>
          );
        }

        if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l))) {
          const ordered = /^\s*\d+\./.test(lines[0]);
          const Tag = ordered ? "ol" : "ul";
          return (
            <Tag key={i} className={`pl-5 space-y-1 ${ordered ? "list-decimal" : "list-disc"}`}>
              {lines.map((l, j) => (
                <li key={j}><Inline text={l.replace(/^\s*([-*]|\d+\.)\s/, "")} /></li>
              ))}
            </Tag>
          );
        }

        const heading = p.match(/^(#{1,3})\s+(.*)$/);
        if (heading && lines.length === 1) {
          return (
            <p key={i} className="font-semibold text-white text-[15px]">
              <Inline text={heading[2]} />
            </p>
          );
        }

        return (
          <p key={i} className="whitespace-pre-wrap">
            <Inline text={p} />
          </p>
        );
      })}
    </>
  );
}

function Inline({ text }: { text: string }) {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|_[^_]+_)/g);
  return (
    <>
      {tokens.map((t, i) => {
        if (/^`[^`]+`$/.test(t))
          return (
            <code key={i} className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[13px]">
              {t.slice(1, -1)}
            </code>
          );
        if (/^\*\*[^*]+\*\*$/.test(t)) return <strong key={i}>{t.slice(2, -2)}</strong>;
        if (/^_[^_]+_$/.test(t)) return <em key={i}>{t.slice(1, -1)}</em>;
        return <Fragment key={i}>{t}</Fragment>;
      })}
    </>
  );
}
