"use client";

import { useState } from "react";
import type { Message } from "../../types/chat";
import { formatTime } from "../../lib/format";
import MarkdownText from "./MarkdownText";
import BuilderContent, { FileOpsSummary, hasBuilderBlocks } from "./BuilderContent";
import TypingIndicator from "./TypingIndicator";
import { CopyIcon, SparkIcon } from "../Icons";

export default function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  if (isUser) {
    return (
      <div className="flex justify-end animate-in">
        {/* Column shrinks to the bubble; the cap makes long messages wrap. */}
        <div className="flex flex-col items-end min-w-0 max-w-[min(75%,560px)]">
          <div className="max-w-full bg-[#FFFFFF] text-[#000000] rounded-[20px] rounded-br-[6px] px-4 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.25)]">
            <p className="text-[14.5px] leading-[1.55] whitespace-pre-wrap [overflow-wrap:anywhere]">
              {message.content}
            </p>
          </div>
          <span className="text-white/30 text-[11px] mt-1 pr-1">{formatTime(message.createdAt)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 items-start animate-in group">
      <Avatar accent><SparkIcon /></Avatar>
      <div className="flex-1 min-w-0 pt-0.5">
        {message.pending && !message.content ? (
          <TypingIndicator />
        ) : (
          <div className={message.error ? "text-red-300" : ""}>
            {hasBuilderBlocks(message.content) ? (
              <BuilderContent message={message} />
            ) : message.fileOps?.length ? (
              <FileOpsSummary text={message.content} fileOps={message.fileOps} />
            ) : (
              <MarkdownText text={message.content} />
            )}
            {message.pending && <span className="inline-block w-2 h-4 ml-0.5 bg-white/60 animate-pulse align-middle" />}
          </div>
        )}
        {!message.pending && (
          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-white/30">
            <span>{formatTime(message.createdAt)}</span>
            <button
              onClick={copy}
              className="flex items-center gap-1 opacity-0 group-hover:opacity-100 hover:text-white/70 transition"
            >
              <CopyIcon className="w-3 h-3" /> {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Avatar({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <div
      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
        accent
          ? "bg-white text-[#09090B] shadow-[0_0_14px_rgba(255,255,255,0.12)]"
          : "bg-[#2e2e35] border border-white/10 text-white/50"
      }`}
    >
      {accent ? (
        <svg viewBox="0 0 24 24" className="w-[17px] h-[17px]" fill="none">
          <path
            d="M12 2.5C13.8 7.2 16.8 10.2 21.5 12C16.8 13.8 13.8 16.8 12 21.5C10.2 16.8 7.2 13.8 2.5 12C7.2 10.2 10.2 7.2 12 2.5Z"
            fill="#09090B"
          />
        </svg>
      ) : (
        children
      )}
    </div>
  );
}
