type P = { className?: string };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const UserIcon = ({ className = "w-3.5 h-3.5" }: P) => (
  <svg className={className} {...base}><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>
);
export const SparkIcon = ({ className = "w-3.5 h-3.5" }: P) => (
  <svg className={className} {...base}><path d="M12 3l1.9 5.6L19.5 10.5 13.9 12.4 12 18l-1.9-5.6L4.5 10.5l5.6-1.9z" /></svg>
);
export const PlusIcon = ({ className = "w-4 h-4" }: P) => (
  <svg className={className} {...base}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
);
export const SendIcon = ({ className = "w-3.5 h-3.5" }: P) => (
  <svg className={className} {...base} strokeWidth={2.5}><line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /></svg>
);
export const StopIcon = ({ className = "w-3 h-3" }: P) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>
);
export const MenuIcon = ({ className = "w-4 h-4" }: P) => (
  <svg className={className} {...base}><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
);
export const ChatIcon = ({ className = "w-4 h-4" }: P) => (
  <svg className={className} {...base}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
);
export const TrashIcon = ({ className = "w-3.5 h-3.5" }: P) => (
  <svg className={className} {...base}><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6M9 6V4h6v2" /></svg>
);
export const PencilIcon = ({ className = "w-3.5 h-3.5" }: P) => (
  <svg className={className} {...base}><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
);
export const CopyIcon = ({ className = "w-3.5 h-3.5" }: P) => (
  <svg className={className} {...base}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
);
