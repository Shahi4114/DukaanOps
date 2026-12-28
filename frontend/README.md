# QuickOps AI — Frontend

Next.js chat interface for the QuickOps AI assistant.

## Run

```bash
npm install
cp .env.example .env.local   # optional: set AI_BACKEND_URL
npm run dev                  # http://localhost:3000
```

Without `AI_BACKEND_URL` the app streams a mock reply, so the UI works on its own.

## Structure

```
src/
  app/
    api/chat/route.ts     POST /api/chat — forwards to AI_BACKEND_URL, or mocks a reply
    layout.tsx, page.tsx  App shell
    globals.css
  components/
    chat/                 ChatHeader, MessageList, MessageBubble, ChatInput,
                          EmptyState, MarkdownText, TypingIndicator
    sidebar/              Sidebar, ConversationItem
    Icons.tsx
  hooks/useChat.ts        Conversations, sending, streaming, stop
  lib/                    api client (streamChat), localStorage, helpers
  types/chat.ts           Message, Conversation
```

## Backend contract

`POST AI_BACKEND_URL` with body:

```json
{ "messages": [{ "role": "user", "content": "Hello" }] }
```

Reply with a `text/plain` stream of the answer (recommended), or JSON `{ "reply": "..." }`.

Conversations are saved in the browser's localStorage.
