"use client";

import { CSSProperties, useRef, useState } from "react";
import { useChat } from "../hooks/useChat";
import Sidebar from "../components/sidebar/Sidebar";
import ChatHeader from "../components/chat/ChatHeader";
import MessageList from "../components/chat/MessageList";
import ChatInput from "../components/chat/ChatInput";
import EmptyState from "../components/chat/EmptyState";
import Workspace from "../components/workspace/Workspace";
import SplitHandle, { useChatPanelWidth } from "../components/workspace/SplitHandle";

const BUILDER_SUGGESTIONS = [
  "A landing page for a coffee shop",
  "A personal portfolio with a projects grid",
  "A pricing page with three plans",
  "A to-do app that saves to localStorage",
];

export default function Home() {
  const chat = useChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const builder = chat.mode === "builder";
  const splitRef = useRef<HTMLDivElement>(null);
  const chatPanel = useChatPanelWidth();

  const closeAnd = (fn: () => void) => () => {
    fn();
    setSidebarOpen(false);
  };

  return (
    <main className="h-screen overflow-hidden flex bg-[#171717] text-white">
      <Sidebar
        conversations={chat.conversations}
        activeId={chat.activeId}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNewChat={closeAnd(chat.newChat)}
        onSelect={(id) => closeAnd(() => chat.selectChat(id))()}
        onDelete={chat.deleteChat}
        onRename={chat.renameChat}
      />

      <section className="flex-1 min-w-0 flex flex-col">
        <ChatHeader
          title={chat.active?.title ?? "New chat"}
          mode={chat.mode}
          onModeChange={chat.setMode}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNewChat={chat.newChat}
        />

        {/* Chat mode: one centred column. Builder: chat on the left, workspace on the right
            (stacked on small screens). */}
        <div ref={splitRef} className={`flex-1 min-h-0 flex ${builder ? "flex-col lg:flex-row" : "flex-col"}`}>
          <div
            // The draggable width applies only side by side (lg+); stacked, the panel is full width.
            style={builder ? ({ "--chat-w": `${chatPanel.width}px` } as CSSProperties) : undefined}
            className={
              builder
                ? "h-[45%] lg:h-auto lg:w-(--chat-w) lg:min-w-[320px] lg:max-w-[calc(100%-360px)] shrink-0 min-h-0 flex flex-col border-b lg:border-b-0 border-white/[0.07]"
                : "flex-1 min-h-0 flex flex-col"
            }
          >
            {!chat.hasLoaded ? (
              <div className="flex-1" />
            ) : chat.active && chat.active.messages.length > 0 ? (
              <MessageList messages={chat.active.messages} />
            ) : builder ? (
              <EmptyState
                onPick={chat.sendMessage}
                title="What should we build?"
                subtitle="Describe a website and watch it come together on the right."
                suggestions={BUILDER_SUGGESTIONS}
              />
            ) : (
              <EmptyState onPick={chat.sendMessage} />
            )}

            <ChatInput
              onSend={chat.sendMessage}
              onStop={chat.stop}
              isStreaming={chat.isStreaming}
              placeholder={builder ? "Describe your website or a change…" : undefined}
            />
          </div>

          {builder && (
            <SplitHandle
              containerRef={splitRef}
              width={chatPanel.width}
              onResize={chatPanel.setWidth}
              onResizeEnd={chatPanel.save}
            />
          )}

          {builder && (
            <Workspace
              files={chat.files}
              isBuilding={chat.isStreaming}
              onSync={chat.activeId ? chat.syncGeneratedFiles : undefined}
            />
          )}
        </div>
      </section>
    </main>
  );
}
