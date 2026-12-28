"use client";

import { FilePen, FilePlus, LoaderCircle, TriangleAlert } from "lucide-react";
import type { FileOpResult, Message } from "../../types/chat";
import { parseBuilderOutput, type BuilderOp } from "../../lib/builder";
import MarkdownText from "./MarkdownText";

/** True when a reply contains <file>/<patch> blocks worth rendering as pills. */
export const hasBuilderBlocks = (text: string) => /<(file|patch)\s+path\s*=/.test(text);

/**
 * An assistant reply from the website builder: prose renders as markdown,
 * each <file>/<patch> block as a compact status pill.
 */
export default function BuilderContent({ message }: { message: Message }) {
  const segments = parseBuilderOutput(message.content);

  // Group consecutive blocks into one wrapping row of pills.
  const groups: ({ type: "text"; text: string } | { type: "ops"; ops: BuilderOp[] })[] = [];
  for (const s of segments) {
    if (s.type === "text") groups.push(s);
    else {
      const last = groups[groups.length - 1];
      if (last?.type === "ops") last.ops.push(s.op);
      else groups.push({ type: "ops", ops: [s.op] });
    }
  }

  // fileOps lists results for complete blocks only, in order.
  let completeIndex = 0;

  return (
    <div className="space-y-3">
      {groups.map((g, i) =>
        g.type === "text" ? (
          <MarkdownText key={i} text={g.text} />
        ) : (
          <div key={i} className="flex flex-wrap gap-1.5">
            {g.ops.map((op, j) => {
              const result = op.complete ? message.fileOps?.[completeIndex++] : undefined;
              return (
                <FilePill
                  key={j}
                  path={op.path}
                  status={
                    !op.complete
                      ? "writing"
                      : (result?.action ?? (op.kind === "patch" ? "updated" : "created"))
                  }
                  reason={result?.reason}
                />
              );
            })}
          </div>
        ),
      )}
    </div>
  );
}

/**
 * A reply whose files arrived another way (the agent wrote them to disk):
 * its text as markdown, then a pill for each file that changed.
 */
export function FileOpsSummary({ text, fileOps }: { text: string; fileOps: FileOpResult[] }) {
  return (
    <div className="space-y-3">
      <MarkdownText text={text} />
      <div className="flex flex-wrap gap-1.5">
        {fileOps.map((r) => (
          <FilePill key={r.path} path={r.path} status={r.action} reason={r.reason} />
        ))}
      </div>
    </div>
  );
}

type PillStatus = FileOpResult["action"] | "writing";

function FilePill({ path, status, reason }: { path: string; status: PillStatus; reason?: string }) {
  const name = path.split("/").pop() || path;

  const state =
    status === "writing"
      ? { icon: <LoaderCircle size={13} className="animate-spin" />, verb: "Writing", tone: "text-white/55" }
      : status === "failed"
        ? { icon: <TriangleAlert size={13} />, verb: "Couldn't update", tone: "text-amber-300/90" }
        : status === "updated"
          ? { icon: <FilePen size={13} />, verb: "Updated", tone: "text-sky-300/90" }
          : { icon: <FilePlus size={13} />, verb: "Created", tone: "text-emerald-300/90" };

  return (
    <span
      title={reason ? `${path}: ${reason}` : path}
      className="inline-flex items-center gap-1.5 h-7 pl-2 pr-2.5 rounded-full border border-white/[0.08] bg-white/[0.04] text-[12px] text-white/75 max-w-full"
    >
      <span className={`shrink-0 flex ${state.tone}`}>{state.icon}</span>
      <span className="truncate">
        {state.verb} <span className="font-mono text-[11.5px] text-white/90">{name}</span>
        {status === "writing" && "…"}
      </span>
    </span>
  );
}
