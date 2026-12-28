import { MessageSquare, PanelsTopLeft } from "lucide-react";
import type { ChatMode } from "../../types/chat";
import { MenuIcon, PlusIcon } from "../Icons";

type Props = {
  title: string;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  onOpenSidebar: () => void;
  onNewChat: () => void;
};

const MODES: { value: ChatMode; label: string; icon: typeof MessageSquare }[] = [
  { value: "chat", label: "Chat", icon: MessageSquare },
  { value: "builder", label: "Builder", icon: PanelsTopLeft },
];

export default function ChatHeader({ title, mode, onModeChange, onOpenSidebar, onNewChat }: Props) {
  return (
    // Equal side columns keep the switcher centred whatever the title's length.
    <header className="h-14 shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 border-b border-white/[0.07]">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenSidebar}
          aria-label="Open sidebar"
          className="md:hidden w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-white/60 hover:bg-white/[0.07]"
        >
          <MenuIcon />
        </button>
        <h2 className="truncate text-[14px] font-medium text-white/80 hidden sm:block">{title}</h2>
      </div>

      <ModeSwitch mode={mode} onChange={onModeChange} />

      <div className="flex justify-end">
        <button
          onClick={onNewChat}
          aria-label="New chat"
          className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:bg-white/[0.07]"
        >
          <PlusIcon />
        </button>
      </div>
    </header>
  );
}

function ModeSwitch({ mode, onChange }: { mode: ChatMode; onChange: (mode: ChatMode) => void }) {
  const index = MODES.findIndex((m) => m.value === mode);

  return (
    <div
      role="radiogroup"
      aria-label="Mode"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const next = MODES[(index + (e.key === "ArrowRight" ? 1 : MODES.length - 1)) % MODES.length];
        onChange(next.value);
        (e.currentTarget.querySelector(`[data-mode="${next.value}"]`) as HTMLElement | null)?.focus();
      }}
      className="relative grid grid-cols-2 p-[3px] rounded-full bg-[#212121] border border-white/10"
    >
      {/* Sliding highlight behind the active option */}
      <span
        aria-hidden
        className="absolute top-[3px] bottom-[3px] left-[3px] w-[calc(50%-3px)] rounded-full bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
        style={{ transform: `translateX(${index * 100}%)` }}
      />
      {MODES.map(({ value, label, icon: Icon }) => {
        const selected = value === mode;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            data-mode={value}
            onClick={() => onChange(value)}
            className={`relative z-10 flex items-center justify-center gap-1.5 h-7 px-3.5 rounded-full text-[12.5px] font-medium transition-all duration-200 outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
              selected ? "text-white" : "text-white/45 hover:text-white/75"
            }`}
          >
            <Icon size={14} strokeWidth={2} />
            {label}
          </button>
        );
      })}
    </div>
  );
}
