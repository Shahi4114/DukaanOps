"use client";

import React, { KeyboardEvent, useEffect, useRef } from "react";
import { text } from "stream/consumers";

type ChatInputProps = {
  task: string;
  setTask: React.Dispatch<React.SetStateAction<string>>;
  handleAddTask: () => void;
};

  

function ChatInput({ task, setTask, handleAddTask }: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  

  useEffect(() => {
    if(
      task === "" && 
      textareaRef.current
    ) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  }, [task]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setTask(e.target.value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleAddTask();
    }
  };

  return (
    <div className="w-full max-w-[800px] z-10 mx-auto   pb-4 shrink-0">
      <div className="flex flex-col gap-2.5 shadow-white shadow-[0_0_20px_rgba(0,0,0,0.9)]/10 drop-shadow-2xl bg-[#212126]/[0.7] border border-white/[0.12] focus-within:border-white/[0.28] rounded-2xl px-3.5 pt-3 pb-2.5 transition-colors duration-150">

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={task}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Enter task..."
          className="bg-transparent  border-none outline-none resize-none w-full text-[14px] leading-relaxed text-white/90 placeholder:text-white/28 overflow-y-auto no-scrollbar min-h-[28px] max-h-[180px]"
        />

        {/* Footer row */}
        <div className="flex items-center justify-between">

          {/* Left — plus button for upcoming features */}
          <div className="flex items-center gap-1">
            <div className="relative group/plus">
              <button
                aria-label="More options — coming soon"
                className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center text-white/40 hover:text-white/75 hover:bg-white/[0.07] hover:border-white/20 transition-colors duration-150"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
              </button>
              {/* Tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-md bg-[#232328] border border-white/10 text-[11px] text-white/45 whitespace-nowrap opacity-0 group-hover/plus:opacity-100 transition-opacity duration-150 pointer-events-none">
                More features soon
              </div>
            </div>
          </div>

          {/* Right — hint + send */}
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] text-white/20 hidden sm:block">
              ↵ to send
            </span>
            <button
              onClick={handleAddTask}
              aria-label="Send task"
              className="w-8 h-8 rounded-lg bg-white flex items-center justify-center hover:bg-white/85 active:scale-95 transition-all duration-150 shrink-0"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"
                stroke="black" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="19" x2="12" y2="5"/>
                <polyline points="5 12 12 5 19 12"/>
              </svg>
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}

export default ChatInput;