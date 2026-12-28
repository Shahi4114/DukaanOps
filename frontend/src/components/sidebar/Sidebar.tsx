"use client";

import { ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PanelLeft, Search, Settings, SquarePen, X } from "lucide-react";
import type { Conversation } from "../../types/chat";
import ConversationItem from "./ConversationItem";
import { groupConversations, matchesQuery } from "./groups";
import { safeGetItem, safeSetItem } from "../../lib/storage";

type Props = {
  conversations: Conversation[];
  activeId: string | null;
  /** Mobile drawer state (below md). */
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
};

/* ---------- Collapsed preference, persisted in localStorage ---------- */

const COLLAPSED_KEY = "quickops-ai:sidebar-collapsed";
const listeners = new Set<() => void>();
// Used when localStorage can't store the preference (full or blocked).
let memoryCollapsed: boolean | null = null;

const collapsedStore = {
  subscribe(cb: () => void) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  get: () => memoryCollapsed ?? safeGetItem(COLLAPSED_KEY) === "1",
  // The server can't see localStorage: render expanded there, then the client
  // switches to the saved preference right after hydration.
  getServer: () => false,
  set(value: boolean) {
    memoryCollapsed = safeSetItem(COLLAPSED_KEY, value ? "1" : "0") ? null : value;
    listeners.forEach((l) => l());
  },
};

const ICON = 18;

export default function Sidebar({
  conversations,
  activeId,
  open,
  onClose,
  onNewChat,
  onSelect,
  onDelete,
  onRename,
}: Props) {
  const collapsed = useSyncExternalStore(collapsedStore.subscribe, collapsedStore.get, collapsedStore.getServer);
  // Animate width only after the user toggles, so restoring a saved
  // preference on load doesn't play a collapse animation.
  const [userToggled, setUserToggled] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const setCollapsed = (value: boolean) => {
    setUserToggled(true);
    collapsedStore.set(value);
  };

  const groups = useMemo(
    () => groupConversations(conversations.filter((c) => matchesQuery(c, query))),
    [conversations, query],
  );

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const openSearch = () => {
    setCollapsed(false);
    requestAnimationFrame(() => searchRef.current?.focus());
  };

  // Desktop-only modifiers: the mobile drawer is always shown expanded.
  const railOnly = collapsed ? "md:hidden" : "";
  const fadeWhenRail = collapsed ? "md:opacity-0 md:pointer-events-none" : "";

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        aria-hidden
        className={`fixed inset-0 z-30 bg-black/50 md:hidden transition-opacity duration-200 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />

      <aside
        aria-label="Chat history"
        className={`fixed md:static inset-y-0 left-0 z-40 shrink-0 flex flex-col bg-[#171717] border-r border-white/[0.06]
          w-[260px] ${collapsed ? "md:w-16" : "md:w-[260px]"}
          transition-transform duration-200 ease-out md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}
          ${userToggled ? "md:transition-[width] md:duration-[250ms] md:ease-[cubic-bezier(0.2,0,0,1)]" : ""}`}
      >
        {/* Top: logo + collapse toggle */}
        <div className="h-14 shrink-0 flex items-center px-2">
          <div className={`flex items-center gap-2.5 pl-2 min-w-0 ${railOnly}`}>
            <LogoMark />
            <span className="text-[15px] font-semibold tracking-tight whitespace-nowrap">
              QuickOps<span className="text-white/40 font-medium"> AI</span>
            </span>
          </div>

          {/* Desktop: collapse / expand */}
          <Tip label={collapsed ? "Open sidebar" : "Close sidebar"} show={collapsed} className={`hidden md:block ml-auto ${collapsed ? "md:mr-auto" : ""}`}>
            <IconButton
              label={collapsed ? "Open sidebar" : "Close sidebar"}
              onClick={() => setCollapsed(!collapsed)}
              aria-expanded={!collapsed}
              cursor={collapsed ? "cursor-e-resize" : "cursor-w-resize"}
            >
              <PanelLeft size={ICON} strokeWidth={1.75} />
            </IconButton>
          </Tip>

          {/* Mobile: close drawer */}
          <div className="md:hidden ml-auto">
            <IconButton label="Close sidebar" onClick={onClose}>
              <X size={ICON} strokeWidth={1.75} />
            </IconButton>
          </div>
        </div>

        {/* Primary actions */}
        <div className="px-2 space-y-0.5 shrink-0">
          <Tip label="New chat" show={collapsed}>
            <RailRow icon={<SquarePen size={ICON} strokeWidth={1.75} />} label="New chat" onClick={onNewChat} fade={fadeWhenRail} />
          </Tip>

          {/* Collapsed rail: search icon expands the sidebar and focuses the field */}
          <Tip label="Search chats" show={collapsed} className={collapsed ? "hidden md:block" : "hidden"}>
            <RailRow icon={<Search size={ICON} strokeWidth={1.75} />} label="Search chats" onClick={openSearch} fade={fadeWhenRail} />
          </Tip>

          <label
            className={`group/search flex items-center gap-3 h-9 pl-[15px] pr-2 rounded-lg border border-white/[0.07] text-white/55 hover:bg-white/[0.05] focus-within:bg-white/[0.06] transition-colors cursor-text ${railOnly}`}
          >
            <Search size={ICON} strokeWidth={1.75} className="shrink-0" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  e.currentTarget.blur();
                }
              }}
              placeholder="Search chats"
              aria-label="Search chats"
              className="flex-1 min-w-0 bg-transparent outline-none text-[13.5px] text-white/90 placeholder:text-white/55"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="shrink-0 p-0.5 rounded text-white/40 hover:text-white/80"
              >
                <X size={14} />
              </button>
            )}
          </label>
        </div>

        {/* History */}
        <nav
          aria-label="Conversations"
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar px-2 pt-5 pb-3 transition-opacity duration-150 ${
            collapsed ? "md:opacity-0 md:invisible" : ""
          }`}
        >
          {groups.map((g) => (
            <section key={g.label} className="mb-5 last:mb-0">
              <h3 className="px-2.5 pb-1.5 text-[12px] font-medium text-white/35 whitespace-nowrap">{g.label}</h3>
              <ul className="space-y-px">
                {g.items.map((c) => (
                  <ConversationItem
                    key={c.id}
                    conversation={c}
                    active={c.id === activeId}
                    onSelect={() => onSelect(c.id)}
                    onDelete={() => onDelete(c.id)}
                    onRename={(t) => onRename(c.id, t)}
                  />
                ))}
              </ul>
            </section>
          ))}

          {groups.length === 0 && (
            <p className="px-2.5 text-[12.5px] text-white/35">
              {query.trim() ? "No chats match your search." : "No conversations yet."}
            </p>
          )}
        </nav>

        {/* Bottom: settings + account */}
        <div className="shrink-0 px-2 py-2 space-y-0.5 border-t border-white/[0.06]">
          <Tip label="Settings — coming soon" show>
            <RailRow
              icon={<Settings size={ICON} strokeWidth={1.75} />}
              label="Settings"
              fade={fadeWhenRail}
              disabled
            />
          </Tip>
          <Tip label="Guest" show={collapsed}>
            <div className="flex items-center gap-3 h-11 pl-[11px] pr-2 rounded-lg overflow-hidden">
              <span className="w-[26px] h-[26px] shrink-0 rounded-full bg-[#2f2f35] text-[12px] font-medium text-white/80 flex items-center justify-center">
                G
              </span>
              <span className={`min-w-0 flex flex-col leading-tight whitespace-nowrap transition-opacity duration-150 ${fadeWhenRail}`}>
                <span className="text-[13.5px] text-white/85">Guest</span>
                <span className="text-[11.5px] text-white/35">Not signed in</span>
              </span>
            </div>
          </Tip>
        </div>
      </aside>
    </>
  );
}

/* ---------------------------- Pieces ---------------------------- */

function LogoMark() {
  return (
    <span className="w-7 h-7 shrink-0 rounded-lg bg-white flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden>
        <path
          d="M12 2.5C13.8 7.2 16.8 10.2 21.5 12C16.8 13.8 13.8 16.8 12 21.5C10.2 16.8 7.2 13.8 2.5 12C7.2 10.2 10.2 7.2 12 2.5Z"
          fill="#0f0f10"
        />
      </svg>
    </span>
  );
}

/** A full-width row: icon on the rail, label fading out when collapsed. */
function RailRow({
  icon,
  label,
  onClick,
  fade,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  onClick?: () => void;
  fade: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`w-full flex items-center gap-3 h-9 pl-[15px] pr-2 rounded-lg overflow-hidden text-[13.5px] transition-colors ${
        disabled ? "text-white/35 cursor-default" : "text-white/80 hover:bg-white/[0.06] active:bg-white/[0.08]"
      }`}
    >
      <span className="shrink-0 flex">{icon}</span>
      <span className={`whitespace-nowrap transition-opacity duration-150 ${fade}`}>{label}</span>
    </button>
  );
}

function IconButton({
  label,
  onClick,
  children,
  cursor = "",
  ...rest
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  cursor?: string;
  "aria-expanded"?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      {...rest}
      className={`w-9 h-9 rounded-lg flex items-center justify-center text-white/55 hover:text-white/90 hover:bg-white/[0.06] transition-colors ${cursor}`}
    >
      {children}
    </button>
  );
}

/** Hover/focus tooltip to the right of a rail item, desktop only. */
function Tip({
  label,
  show,
  className = "",
  children,
}: {
  label: string;
  show: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative group/tip ${className}`}>
      {children}
      {show && (
        <span
          role="tooltip"
          className="hidden md:block absolute left-full top-1/2 -translate-y-1/2 ml-2 z-50 px-2 py-1 rounded-md bg-[#2a2a2e] text-[12px] text-white/90 whitespace-nowrap shadow-lg pointer-events-none opacity-0 translate-x-[-2px] group-hover/tip:opacity-100 group-hover/tip:translate-x-0 group-has-focus-visible/tip:opacity-100 transition duration-150"
        >
          {label}
        </span>
      )}
    </div>
  );
}
