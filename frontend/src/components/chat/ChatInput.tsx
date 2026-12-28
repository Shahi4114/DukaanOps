"use client";

import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { Button, Glass } from "glisse";
// Glisse injects its styles on the client; importing them here too puts them in
// the server-rendered HTML, so the glass is styled on first paint.
import "glisse/styles.css";
import { PlusIcon, SendIcon, StopIcon } from "../Icons";
import { MAX_PROMPT_CHARS } from "../../lib/limits";

type Props = {
  onSend: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  placeholder?: string;
};

// Glisse's stylesheet is unlayered, so it beats Tailwind's layered utilities.
// Layout and spacing therefore live on plain wrapper elements; the glass's
// shape comes from an inline border radius, which Glisse reads to draw its rim.
const GLASS_RADIUS = 26;

export default function ChatInput({ onSend, onStop, isStreaming, placeholder = "Message QuickOps AI…" }: Props) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  };

  useEffect(() => {
    if (!isStreaming) ref.current?.focus();
  }, [isStreaming]);

  const tooLong = value.length > MAX_PROMPT_CHARS;
  // Show the count once the prompt gets close to the limit.
  const showCount = value.length > MAX_PROMPT_CHARS * 0.9;

  const submit = () => {
    if (!value.trim() || isStreaming || tooLong) return;
    onSend(value);
    setValue("");
    requestAnimationFrame(resize);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const canSend = value.trim().length > 0 && !tooLong;

  return (
    <div className="w-full max-w-[800px] mx-auto px-4 pb-4 shrink-0">
      {/* Soft floating shadow, outside the glass so it doesn't dim the frost. */}
      <div
        className="relative shadow-[0_10px_40px_-12px_rgba(0,0,0,0.55),0_2px_8px_-2px_rgba(0,0,0,0.25)]"
        style={{ borderRadius: GLASS_RADIUS }}
      >
        <Glass style={{ borderRadius: GLASS_RADIUS }}>
          <div className="flex flex-col gap-2 px-4 pt-3.5 pb-2.5 text-(--lg-foreground)">
            <textarea
              ref={ref}
              rows={1}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                resize();
              }}
              onKeyDown={onKeyDown}
              placeholder={placeholder}
              aria-label={placeholder.replace(/…$/, "")}
              aria-invalid={tooLong || undefined}
              aria-describedby={showCount ? "prompt-length" : undefined}
              className="bg-transparent outline-none resize-none w-full text-[15px] leading-relaxed text-(--lg-foreground) placeholder:text-[color-mix(in_srgb,var(--lg-foreground)_42%,transparent)] caret-(--lg-fill) no-scrollbar min-h-[28px] max-h-[200px]"
            />

            <div className="flex items-center justify-between">
              <div className="relative group/plus">
                <Button
                  size="md"
                  aria-label="Attach — coming soon"
                  icon={<PlusIcon className="" />}
                />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 rounded-md bg-[#232328]/90 border border-white/10 text-[11px] text-white/60 whitespace-nowrap opacity-0 group-hover/plus:opacity-100 transition-opacity pointer-events-none">
                  Attachments soon
                </div>
              </div>

              <div className="flex items-center gap-3">
                {showCount ? (
                  <span
                    id="prompt-length"
                    aria-live="polite"
                    className={`text-[11px] tabular-nums ${tooLong ? "text-red-400" : "opacity-50"}`}
                  >
                    {value.length.toLocaleString("en-US")} / {MAX_PROMPT_CHARS.toLocaleString("en-US")}
                    {tooLong && " — too long to send"}
                  </span>
                ) : (
                  <span className="text-[11px] opacity-35 hidden sm:block">↵ send · ⇧↵ new line</span>
                )}
                {isStreaming ? (
                  <Button
                    variant="filled"
                    size="md"
                    onClick={onStop}
                    aria-label="Stop generating"
                    icon={<StopIcon className="" />}
                  />
                ) : (
                  <Button
                    variant="filled"
                    size="md"
                    onClick={submit}
                    disabled={!canSend}
                    aria-label="Send message"
                    icon={<SendIcon className="" />}
                  />
                )}
              </div>
            </div>
          </div>
        </Glass>
      </div>
      <p className="text-center text-[11px] text-white/25 mt-2">
        AI can make mistakes. Check important information.
      </p>
    </div>
  );
}
