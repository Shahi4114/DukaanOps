import { SparkIcon } from "../Icons";

const SUGGESTIONS = [
  "Explain how a REST API works",
  "Write a Python script to rename files",
  "Summarise the key points of a long text",
  "Help me debug a React useEffect loop",
];

type Props = {
  onPick: (text: string) => void;
  title?: string;
  subtitle?: string;
  suggestions?: string[];
};

export default function EmptyState({
  onPick,
  title = "How can I help you today?",
  subtitle = "Ask anything, or start from a suggestion.",
  suggestions = SUGGESTIONS,
}: Props) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex items-center justify-center px-4">
      <div className="max-w-[640px] w-full text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center">
            <svg className="w-8 h-8 text-white" viewBox="0 0 32 32" fill="none">
              <path
                d="M16 2.5C17.8 10.2 21.8 14.2 29.5 16C21.8 17.8 17.8 21.8 16 29.5C14.2 21.8 10.2 17.8 2.5 16C10.2 14.2 14.2 10.2 16 2.5Z"
                fill="currentColor"
              />
              <circle cx="16" cy="16" r="3" fill="#09090B" />
            </svg>
          </div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-white/40 text-sm mt-2">{subtitle}</p>

        <div className="grid sm:grid-cols-2 gap-2.5 mt-8 text-left">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => onPick(s)}
              className="px-4 py-3 rounded-xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/20 text-[13px] text-white/70 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
