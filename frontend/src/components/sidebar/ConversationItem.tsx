"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { Conversation } from "../../types/chat";

type Props = {
  conversation: Conversation;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onRename: (title: string) => void;
};

export default function ConversationItem({ conversation, active, onSelect, onDelete, onRename }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(conversation.title);

  const save = () => {
    onRename(draft);
    setEditing(false);
  };

  return (
    <li
      className={`group relative flex items-center h-9 rounded-lg text-[13.5px] transition-colors ${
        active ? "bg-white/[0.09] text-white" : "text-white/70 hover:bg-white/[0.05] hover:text-white/90"
      }`}
    >
      {editing ? (
        <input
          autoFocus
          value={draft}
          aria-label="Rename conversation"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              setDraft(conversation.title);
              setEditing(false);
            }
          }}
          className="flex-1 min-w-0 mx-1.5 h-7 bg-[#1c1c1f] border border-white/20 rounded-md px-2 outline-none text-white"
        />
      ) : (
        <button
          type="button"
          onClick={onSelect}
          aria-current={active ? "page" : undefined}
          title={conversation.title}
          className="flex-1 min-w-0 h-full px-2.5 text-left truncate rounded-lg outline-none focus-visible:ring-1 focus-visible:ring-white/30"
        >
          {conversation.title}
        </button>
      )}

      {!editing && (
        <div
          className={`absolute right-1 top-1/2 -translate-y-1/2 items-center gap-0.5 pl-6 rounded-r-lg ${
            active ? "flex" : "hidden group-hover:flex group-focus-within:flex"
          } ${
            // Fade the title out under the actions instead of a hard cut.
            active
              ? "bg-[linear-gradient(to_right,transparent,#232325_40%)]"
              : "bg-[linear-gradient(to_right,transparent,#19191b_40%)]"
          }`}
        >
          <button
            type="button"
            aria-label="Rename"
            onClick={() => {
              setDraft(conversation.title);
              setEditing(true);
            }}
            className="p-1.5 rounded-md text-white/45 hover:text-white/90 hover:bg-white/[0.08]"
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            aria-label="Delete"
            onClick={onDelete}
            className="p-1.5 rounded-md text-white/45 hover:text-red-300 hover:bg-white/[0.08]"
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </li>
  );
}
