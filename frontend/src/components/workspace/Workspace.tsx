"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CodeXml, Copy, Download, Eye, FileCode, FolderSync, House, LoaderCircle, PanelsTopLeft, RotateCw } from "lucide-react";
import type { SiteFiles } from "../../types/chat";
import { downloadBlob, zipFiles } from "../../lib/zip";
import { buildPreviewHtml, PREVIEW_NAVIGATE, type PreviewNavigateMessage } from "../../lib/builder";

type Props = {
  files: SiteFiles;
  isBuilding: boolean;
  /** Loads the files the backend wrote to generated_websites/. Leave out to hide Sync. */
  onSync?: () => Promise<void>;
};

type Tab = "preview" | "code";

export default function Workspace({ files, isBuilding, onSync }: Props) {
  // Which page of the site the preview shows (null = its home page), and the
  // #anchor to scroll to once it loads.
  const [nav, setNav] = useState<{ page: string; hash: string } | null>(null);
  const page = nav && nav.page in files ? nav : null;
  const previewHtml = useMemo(() => buildPreviewHtml(files, page?.page, page?.hash), [files, page?.page, page?.hash]);
  const frameRef = useRef<HTMLIFrameElement>(null);

  // The preview asks to open another page of the site (see navGuard in lib/builder).
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow) return; // Only our own preview.
      const msg = e.data as Partial<PreviewNavigateMessage> | null;
      if (msg?.type !== PREVIEW_NAVIGATE || typeof msg.path !== "string") return;
      if (/\.html?$/i.test(msg.path) && msg.path in files) {
        setNav({ page: msg.path, hash: typeof msg.hash === "string" ? msg.hash : "" });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [files]);

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const sync = async () => {
    if (!onSync) return;
    setSyncing(true);
    setSyncError(null);
    try {
      await onSync();
    } catch (e) {
      setSyncError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const [tab, setTab] = useState<Tab>("preview");
  const [reloadKey, setReloadKey] = useState(0);
  const paths = useMemo(() => sortPaths(Object.keys(files)), [files]);
  const hasFiles = paths.length > 0;

  return (
    <section aria-label="Website workspace" className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#121212]">
      {/* Toolbar */}
      <div className="h-12 shrink-0 flex items-center gap-2 px-3 border-b border-white/[0.07]">
        <div role="tablist" aria-label="Workspace view" className="flex p-[3px] rounded-lg bg-[#1c1c1c] border border-white/[0.08]">
          <TabButton active={tab === "preview"} onClick={() => setTab("preview")} icon={<Eye size={14} />} label="Preview" />
          <TabButton active={tab === "code"} onClick={() => setTab("code")} icon={<CodeXml size={14} />} label="Code" />
        </div>

        {tab === "preview" && page && page.page !== "index.html" && (
          <button
            type="button"
            onClick={() => setNav(null)}
            title="Back to the home page"
            className="flex items-center gap-1.5 h-7 pl-2 pr-2.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[12px] text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <House size={13} />
            <span className="font-mono text-[11.5px] max-w-[160px] truncate">{page.page}</span>
          </button>
        )}

        {isBuilding && (
          <span className="flex items-center gap-1.5 text-[12px] text-white/50 ml-1">
            <LoaderCircle size={13} className="animate-spin" /> Building…
          </span>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          {hasFiles && (
            <span className="hidden sm:block text-[11.5px] text-white/35 mr-1">
              {paths.length} file{paths.length === 1 ? "" : "s"}
            </span>
          )}
          {syncError && <span className="text-[11.5px] text-amber-300/90 mr-1">{syncError}</span>}
          {onSync && (
            <button
              type="button"
              onClick={sync}
              disabled={syncing || isBuilding}
              title="Load the latest files from generated_websites/"
              className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[12.5px] text-white/60 hover:text-white/90 hover:bg-white/[0.06] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <FolderSync size={14} className={syncing ? "animate-pulse" : ""} /> Sync
            </button>
          )}
          {tab === "preview" && previewHtml && (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              aria-label="Reload preview"
              title="Reload preview"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/55 hover:text-white/90 hover:bg-white/[0.06] transition-colors"
            >
              <RotateCw size={15} />
            </button>
          )}
          <button
            type="button"
            disabled={!hasFiles}
            onClick={() => downloadBlob(zipFiles(files), "website.zip")}
            className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white text-black text-[12.5px] font-medium hover:bg-white/85 active:scale-[0.98] transition disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <Download size={14} /> Download
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0">
        {!hasFiles ? (
          <Placeholder building={isBuilding} />
        ) : tab === "preview" ? (
          previewHtml ? (
            <iframe
              ref={frameRef}
              key={reloadKey}
              title="Website preview"
              srcDoc={previewHtml}
              // No allow-same-origin: generated code can't reach this app's storage or cookies.
              // External links open as normal tabs (escape the sandbox), never inside the preview.
              sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox"
              className="w-full h-full bg-white border-0"
            />
          ) : (
            <Placeholder building={isBuilding} message="No index.html yet: the preview starts once the site has an HTML page." />
          )
        ) : (
          <CodeView files={files} paths={paths} />
        )}
      </div>
    </section>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex items-center gap-1.5 h-7 px-3 rounded-md text-[12.5px] font-medium transition-all duration-200 ${
        active ? "bg-white/10 text-white" : "text-white/45 hover:text-white/75"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function Placeholder({ building, message }: { building: boolean; message?: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-6">
      <div className="w-11 h-11 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-white/50 mb-4">
        {building ? <LoaderCircle size={20} className="animate-spin" /> : <PanelsTopLeft size={20} />}
      </div>
      <p className="text-[14px] text-white/75 font-medium">{building ? "Building your site…" : "Your website will appear here"}</p>
      <p className="text-[12.5px] text-white/35 mt-1.5 max-w-[300px]">
        {message ?? "Describe the site you want in the chat, then refine it with follow-up messages."}
      </p>
    </div>
  );
}

function CodeView({ files, paths }: { files: SiteFiles; paths: string[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const selected = picked && picked in files ? picked : paths.includes("index.html") ? "index.html" : paths[0];
  const code = files[selected] ?? "";
  const lines = code.split("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="h-full flex min-h-0">
      {/* File explorer */}
      <nav aria-label="Files" className="w-48 shrink-0 overflow-y-auto no-scrollbar border-r border-white/[0.07] py-2 px-1.5">
        {paths.map((p) => {
          const depth = p.split("/").length - 1;
          const isActive = p === selected;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setPicked(p)}
              title={p}
              style={{ paddingLeft: 8 + depth * 12 }}
              className={`w-full flex items-center gap-1.5 h-7 pr-2 rounded-md text-left text-[12.5px] transition-colors ${
                isActive ? "bg-white/[0.09] text-white" : "text-white/60 hover:bg-white/[0.05] hover:text-white/90"
              }`}
            >
              <FileCode size={13} className="shrink-0 opacity-60" />
              <span className="truncate">
                {depth > 0 && <span className="text-white/30">{p.slice(0, p.lastIndexOf("/") + 1)}</span>}
                {p.split("/").pop()}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Viewer */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-9 shrink-0 flex items-center justify-between px-3 border-b border-white/[0.06] text-[12px] text-white/45">
          <span className="font-mono truncate">{selected}</span>
          <button type="button" onClick={copy} className="flex items-center gap-1 hover:text-white/85 transition-colors">
            {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="flex-1 min-h-0 overflow-auto py-3 text-[12.5px] leading-[1.6] font-mono text-white/85">
          <code className="grid grid-cols-[auto_1fr]">
            {lines.map((l, i) => (
              <span key={i} className="contents">
                <span className="select-none text-right pl-3 pr-4 text-white/20">{i + 1}</span>
                <span className="pr-4 whitespace-pre">{l || " "}</span>
              </span>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
}

/** index.html first, then root files, then folders, alphabetically. */
function sortPaths(paths: string[]) {
  return [...paths].sort((a, b) => {
    if (a === "index.html") return -1;
    if (b === "index.html") return 1;
    const da = a.includes("/") ? 1 : 0;
    const db = b.includes("/") ? 1 : 0;
    return da - db || a.localeCompare(b);
  });
}
