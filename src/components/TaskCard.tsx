"use client";

import { Task } from "@/app/page";
import { useState, useRef, useEffect, useLayoutEffect } from "react";

function TaskCard({
  task,
  handleDeleteTask,
  handleEditTask,
  latestTaskId,
}: {
  task: Task;
  handleDeleteTask: (id: number) => void;
  handleEditTask: (id: number, newText: string) => void;
  latestTaskId: number | null;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState(task.text);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editWidth, setEditWidth] = useState<number | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);

  // close menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // measure bubble width before entering edit mode
  const handleStartEdit = () => {
    if (bubbleRef.current) {
      setEditWidth(bubbleRef.current.getBoundingClientRect().width);
    }
    setIsEditing(true);
    setMenuOpen(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditedText(task.text);
    setEditWidth(null);
  };

  const handleSaveEdit = () => {
    if (editedText.trim() === "") return;
    handleEditTask(task.id, editedText);
    setIsEditing(false);
    setEditWidth(null);
  };

  const handleEditInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setEditedText(e.target.value);
    const el = editTextareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    }
  };

  useLayoutEffect(() => {
    if (isEditing && editTextareaRef.current) {
      const el = editTextareaRef.current;
      el.focus();
      el.selectionStart = el.selectionEnd = el.value.length;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 400)}px`;
    }
  }, [isEditing]);

  const shouldAnimate = task.id === latestTaskId;

  return (
    <div className={`flex gap-3  items-start w-full justify-end ${shouldAnimate ? "animate-in" : ""}`}>

      {/* Bubble column */}
      <div 
        className="flex flex-col items-end group flex-1 min-w-0 relative" 
        ref={menuRef}
        >

        {/* Bubble */}


        
        <div
          ref={bubbleRef}
          style={isEditing && editWidth ? { width: Math.max(editWidth, 280) } : undefined}
          className="bg-[#2a2a2f] border  border-white/[0.08] rounded-tl-2xl rounded-tr-sm rounded-br-2xl rounded-bl-2xl px-4 py-3 max-w-full"
        >
          <div className="flex items-start gap-2">

            {/* Text / edit area */}
            <div className="flex-1 min-w-0">
              {!isEditing ? (
                <p className="text-white/90  text-sm leading-relaxed min-h-[44px]">
                  {task.text}
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  <textarea
                    rows={1}
                    value={editedText}
                    ref={editTextareaRef}
                    onChange={handleEditInputChange}
                    className="w-full bg-[#222227] no-scrollbar p-2 rounded-lg border border-white/30 outline-none text-sm text-white/90 resize-none"
                  />
                  <div className="flex gap-2 justify-end">
                    <button
                      onClick={handleCancelEdit}
                      className="px-3 py-1 text-sm rounded-md bg-white/[0.08] text-white/70 hover:bg-white/[0.12] transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="px-3 py-1 text-sm rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Three-dot button */}
            <div className="shrink-0">
              <button
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Task options"
                className="flex flex-col gap-[3px] items-center justify-center p-3 rounded-md
                           text-transparent group-hover:text-white/40
                           hover:!text-white/75 hover:bg-white/[0.08] transition-colors duration-150 mt-0.5"
              >
                <span className="w-[3px] h-[3px] rounded-full bg-current block" />
                <span className="w-[3px] h-[3px] rounded-full bg-current block" />
                <span className="w-[3px] h-[3px] rounded-full bg-current block" />
              </button>
            </div>

          </div>
        </div>

        {/* Dropdown */}
        {menuOpen && (
          <div className="absolute top-0 right-0 mt-8 w-44 bg-[#232328] border border-white/[0.12] rounded-xl p-1 z-50">
            <button
              onClick={handleStartEdit}
              className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg text-[13px] text-white/70 hover:text-white/90 hover:bg-white/[0.07] transition-colors text-left"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
              Update
            </button>

            <button disabled
              className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg text-[13px] text-white/25 cursor-default text-left">
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              Duplicate
              <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-white/[0.06] text-white/30">Soon</span>
            </button>

            <button disabled
              className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg text-[13px] text-white/25 cursor-default text-left">
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              Remind me
              <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-white/[0.06] text-white/30">Soon</span>
            </button>

            <div className="border-t border-white/[0.07] my-1" />

            <button
              onClick={() => { handleDeleteTask(task.id); setMenuOpen(false); }}
              className="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-lg text-[13px] text-red-300 hover:bg-red-500/[0.12] transition-colors text-left"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14H6L5 6" />
                <path d="M10 11v6M14 11v6M9 6V4h6v2" />
              </svg>
              Delete
            </button>
          </div>
        )}

        {/* Timestamp */}
        <div className="pr-1 ">
          <span className="text-white/30 text-[11px]">
            {new Date(task.createdAt).toLocaleDateString()} •{" "}
            {new Date(task.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            })}
          </span>
        </div>
      </div>

      {/* Avatar — right side */}
      <div className="w-7 h-7 rounded-full bg-[#2e2e35] border border-white/10 flex items-center justify-center shrink-0 mt-1">
        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-white/50"
          viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
        </svg>
      </div>

    </div>
  );
}

export default TaskCard;