"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChatMode, ChatRequestMessage, Conversation, Message, SiteFiles } from "../types/chat";
import { fetchGeneratedFiles, streamChat, streamWebsiteBuilder } from "../lib/api";
import { createId } from "../lib/id";
import { titleFrom } from "../lib/format";
import { MAX_PROMPT_CHARS } from "../lib/limits";
import { loadConversations, loadFiles, removeFiles, saveConversations, saveFiles } from "../lib/storage";
import { applyBuilderOutput, buildPreviewHtml, diffFiles, summarizeBuilderOutput } from "../lib/builder";

const now = () => new Date().toISOString();
const EMPTY_FILES: SiteFiles = {};
/** How often to re-read generated_websites/ while a builder reply streams. */
const DISK_POLL_MS = 2500;

/** Earlier builder replies carry whole files; the model gets those via activeFiles instead. */
const toRequestMessage = ({ role, content }: Message): ChatRequestMessage => ({
  role,
  content: role === "assistant" && /<(file|patch)\s/.test(content) ? summarizeBuilderOutput(content) : content,
});

export function useChat() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [mode, setMode] = useState<ChatMode>("chat");
  const [filesById, setFilesById] = useState<Record<string, SiteFiles>>({});
  const abortRef = useRef<AbortController | null>(null);
  const filesRef = useRef(filesById);
  filesRef.current = filesById;

  useEffect(() => {
    const saved = loadConversations();
    setConversations(saved);
    setActiveId(saved[0]?.id ?? null);
    setFilesById(Object.fromEntries(saved.map((c) => [c.id, loadFiles(c.id)])));
    setHasLoaded(true);
  }, []);

  useEffect(() => {
    if (hasLoaded) saveConversations(conversations);
  }, [conversations, hasLoaded]);

  const active = conversations.find((c) => c.id === activeId) ?? null;
  const files = (activeId && filesById[activeId]) || EMPTY_FILES;
  const previewHtml = useMemo(() => buildPreviewHtml(files), [files]);

  const setFilesFor = (id: string, next: SiteFiles) => setFilesById((prev) => ({ ...prev, [id]: next }));

  const updateConversation = (id: string, fn: (c: Conversation) => Conversation) =>
    setConversations((prev) => prev.map((c) => (c.id === id ? fn(c) : c)));

  const updateMessage = (convId: string, msgId: string, fn: (m: Message) => Message) =>
    updateConversation(convId, (c) => ({
      ...c,
      updatedAt: now(),
      messages: c.messages.map((m) => (m.id === msgId ? fn(m) : m)),
    }));

  const sendMessage = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || isStreaming || content.length > MAX_PROMPT_CHARS) return;

      const userMsg: Message = { id: createId(), role: "user", content, createdAt: now() };
      const botMsg: Message = {
        id: createId(),
        role: "assistant",
        content: "",
        createdAt: now(),
        pending: true,
      };

      let convId = activeId;
      let history: Message[] = [];

      if (!active) {
        convId = createId();
        const conv: Conversation = {
          id: convId,
          title: titleFrom(content),
          messages: [userMsg, botMsg],
          createdAt: now(),
          updatedAt: now(),
        };
        setConversations((prev) => [conv, ...prev]);
        setActiveId(convId);
      } else {
        history = active.messages.filter((m) => !m.error);
        updateConversation(active.id, (c) => ({
          ...c,
          updatedAt: now(),
          messages: [...c.messages, userMsg, botMsg],
        }));
      }

      const id = convId!;
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const requestMessages = [...history, userMsg].map(toRequestMessage);
      const isBuilder = mode === "builder";
      const baseFiles = filesRef.current[id] ?? {};
      let full = "";
      let appliedOps = 0;

      // Builder: re-apply the reply to the files as it streams in, and publish
      // the result whenever another <file>/<patch> block has closed.
      const applyReply = (final: boolean) => {
        const { files: next, results } = applyBuilderOutput(baseFiles, full);
        if (!final && results.length === appliedOps) return;
        appliedOps = results.length;
        setFilesFor(id, next);
        updateMessage(id, botMsg.id, (m) => ({ ...m, fileOps: results }));
        if (final) saveFiles(id, next);
      };

      const onToken = (chunk: string) => {
        full += chunk;
        updateMessage(id, botMsg.id, (m) => ({ ...m, content: m.content + chunk }));
        if (isBuilder) applyReply(false);
      };

      // The backend agent writes files to disk with its tools and streams only a
      // summary, so also read generated_websites/ while it works and when it's done.
      // If the reply carries <file>/<patch> blocks instead, those win.
      let finished = false;
      let lastDisk = "";
      const syncFromDisk = async (final: boolean) => {
        if (appliedOps > 0) return;
        let disk: SiteFiles;
        try {
          disk = await fetchGeneratedFiles();
        } catch {
          return;
        }
        if (!final && finished) return; // A late poll mustn't overwrite the final read.
        const key = JSON.stringify(disk);
        if (!Object.keys(disk).length || (key === lastDisk && !final)) return;
        lastDisk = key;
        setFilesFor(id, disk);
        updateMessage(id, botMsg.id, (m) => ({ ...m, fileOps: diffFiles(baseFiles, disk) }));
        if (final) saveFiles(id, disk);
      };
      const diskTimer = isBuilder ? setInterval(() => void syncFromDisk(false), DISK_POLL_MS) : null;

      try {
        if (isBuilder) {
          await streamWebsiteBuilder(
            {
              prompt: content,
              fileTree: Object.keys(baseFiles),
              activeFiles: baseFiles,
              messages: requestMessages,
            },
            onToken,
            controller.signal,
          );
        } else {
          await streamChat(requestMessages, onToken, controller.signal);
        }
        updateMessage(id, botMsg.id, (m) => ({ ...m, pending: false }));
      } catch (err) {
        const aborted = controller.signal.aborted;
        updateMessage(id, botMsg.id, (m) => ({
          ...m,
          pending: false,
          error: !aborted,
          content: aborted
            ? m.content || "_Stopped._"
            : `Something went wrong: ${(err as Error).message}`,
        }));
      } finally {
        if (diskTimer) clearInterval(diskTimer);
        finished = true;
        if (isBuilder) {
          // Keep whatever blocks completed, even if the stream was stopped;
          // with no blocks, take the files the agent wrote to disk.
          if (applyBuilderOutput(baseFiles, full).results.length > 0) applyReply(true);
          else await syncFromDisk(true);
        }
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, activeId, isStreaming, mode],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const newChat = useCallback(() => {
    stop();
    setActiveId(null);
  }, [stop]);

  const selectChat = useCallback(
    (id: string) => {
      if (isStreaming) stop();
      setActiveId(id);
    },
    [isStreaming, stop],
  );

  const deleteChat = useCallback(
    (id: string) => {
      if (id === activeId) {
        stop();
        setActiveId(null);
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
      setFilesById((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      removeFiles(id);
    },
    [activeId, stop],
  );

  /** Loads generated_websites/ into the open chat's workspace. */
  const syncGeneratedFiles = useCallback(async () => {
    if (!activeId) return;
    const disk = await fetchGeneratedFiles();
    setFilesFor(activeId, disk);
    saveFiles(activeId, disk);
  }, [activeId]);

  const renameChat = useCallback((id: string, title: string) => {
    if (!title.trim()) return;
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title: title.trim() } : c)));
  }, []);

  return {
    conversations,
    active,
    activeId,
    isStreaming,
    hasLoaded,
    mode,
    setMode,
    files,
    previewHtml,
    syncGeneratedFiles,
    sendMessage,
    stop,
    newChat,
    selectChat,
    deleteChat,
    renameChat,
  };
}
