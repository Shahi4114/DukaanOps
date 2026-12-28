# QuickOps AI frontend: QA and security test plan

This plan covers the Next.js app in `frontend/`: the chat, the Website Builder, the preview, and the three API routes. The FastAPI backend is out of scope. The tests never call it, and they never call an LLM or any other external service.

**Status at the time of writing (28 Dec 2026)**

| Check | Command | Result |
|---|---|---|
| Production build (Next.js 16.5.3) | `npm run build` | succeeds with no warnings |
| Unit and integration tests | `npm run test:run` | 20 files, **274/274 passed**, no console output |
| Coverage | `npm run test:coverage` | 96.0% statements · 92.4% branches · 92.2% functions · 97.9% lines |
| End-to-end tests (Chromium) | `npm run test:e2e` | **13/13 passed**, 2 runs in a row, no retries |
| Dependencies | `npm audit` | **0 vulnerabilities** (production and development) |
| Types | `npx tsc --noEmit` | clean |
| Lint | `npx eslint .` | 0 errors. One warning that predates this work: unused `SparkIcon` import in `EmptyState.tsx` |

---

## 1. Test architecture and strategy

### Layers

| Layer | Tool | Where | What it proves |
|---|---|---|---|
| Unit | Vitest 5 + jsdom | `__tests__/lib/`, `__tests__/components/sidebar/groups.test.ts` | Pure logic: the builder parser and patcher, the stream reader, storage validation, zip, grouping |
| Component | React Testing Library + user-event | `__tests__/components/` | What a user sees and can do, through accessible roles and names |
| Hook | `renderHook` | `__tests__/hooks/` | Chat state: streaming, stop, errors, persistence, builder file sync |
| API route | Vitest, **node** environment | `__tests__/app/api/` | Validation, size limits, forwarding, error mapping, the development-only file reader |
| Integration | RTL on the real `page.tsx` | `__tests__/app/page.test.tsx` | Full flows across the hook, sidebar, composer and workspace |
| Real preview script | `jsdom` with scripts enabled | `__tests__/lib/previewGuard.test.ts` | The navigation guard injected into generated sites, run as the browser would run it |
| End to end | Playwright (Chromium) | `tests/e2e/` | The running app: real streaming, the real sandboxed iframe, real response headers, real mouse drags |

### Principles

- **No live network.** `fetch` is replaced with `mockFetch()`. It returns `ReadableStream` bodies built by `streamResponse()`, which can model:
  - chunks split at arbitrary byte offsets, including through the middle of a multi-byte UTF-8 character
  - delays between chunks
  - a drop partway through the stream
  - a stream that hangs

  In E2E, `AI_BACKEND_URL` is blank, so the routes serve their built-in mock replies. A fixture also blocks every request to a host other than the app.
- **No real files.** The E2E server points `GENERATED_WEBSITES_DIR` at an empty temporary folder. The route tests build their own temporary folders, including symlinks and dotfiles.
- **Clean state for every test.** `vitest.setup.ts`:
  - clears `localStorage` and `sessionStorage`
  - restores mocks, stubbed globals and environment variables
  - switches back to real timers
  - unmounts React trees after each test
- **Zero console noise.** An unexpected `console.error` or `console.warn` fails the test. A test that expects one must call `allowConsole()`. In E2E, any page error or console error fails the test, apart from the browser's own expected sandbox or blocking messages.
- **Accessible queries first.** Tests use `getByRole` and `getByLabelText`. If a test can't find a control by role, that's treated as an accessibility bug in the component.
- **Deterministic time.** Idle timeouts and polling are tested with fake timers rather than real waits.
- **No retries.** Playwright runs with `retries: 0`. A flaky test is treated as a bug to fix.

### Shared test doubles

| File | What it provides |
|---|---|
| `vitest.setup.ts` | Mocks `glisse` with plain accessible elements, since it needs SVG filters and canvas. Adds `matchMedia`, `ResizeObserver`, `IntersectionObserver`, pointer capture, `scrollIntoView`/`scrollTo`, the clipboard and `URL.createObjectURL`. Installs the console guard. |
| `__tests__/helpers/streams.ts` | `streamResponse()`, `splitBytes()`, `errorResponse()`, `mockFetch()`, `bodyOf()` |
| `__tests__/helpers/console.ts` | `allowConsole()` |
| `tests/e2e/fixtures.ts` | The `test` fixture (blocks external hosts, fails on console errors), `composer()` and `stubBuilder()` |

---

## 2. Test case matrix

Type: **F** = functional, **E** = edge case, **S** = security. Paths are relative to `frontend/`.

### 2.1 Chat composer and messages

| ID | Module | Scenario | Type | Expected result | Automated file |
|---|---|---|---|---|---|
| CH-01 | ChatInput | Enter sends | F | `onSend("Hello")` is called and the box clears | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-02 | ChatInput | Shift+Enter | F | Adds a new line and doesn't send | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-03 | ChatInput | Enter during IME composition | E | Doesn't send | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-04 | ChatInput | Empty or whitespace-only prompt | E | Send is disabled and Enter does nothing | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-05 | ChatInput | While a reply is streaming | F | Stop replaces Send, Enter doesn't send and the typed text is kept | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-06 | ChatInput | Prompt near or over 50,000 characters | E | Counter appears at 90% of the limit. Over the limit: "too long to send", `aria-invalid`, Send disabled | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-07 | ChatInput | Prompt of exactly 50,000 characters | E | Sends | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-08 | ChatInput | Prompt not logged (F7) | S | `console.log` is never called | `__tests__/components/chat/ChatInput.test.tsx` |
| CH-09 | MarkdownText | Supported markdown | F | Heading, bold, italic, inline code, lists, quote | `__tests__/components/chat/MessageBubble.test.tsx` |
| CH-10 | MarkdownText | Code fence still streaming (unclosed) | E | Renders as a code block | `__tests__/components/chat/MessageBubble.test.tsx` |
| CH-11 | MarkdownText / MessageBubble | Copy a code block or a reply | F | The clipboard holds the exact text and the button says "Copied" | `__tests__/components/chat/MessageBubble.test.tsx` |
| CH-12 | MessageBubble | Builder pills | F | Created, Updated, "Couldn't update" (reason in the tooltip), and "Writing…" for an unfinished block | `__tests__/components/chat/MessageBubble.test.tsx` |
| CH-13 | MessageBubble | Files the agent wrote to disk | F | Summary text plus one pill per file | `__tests__/components/chat/MessageBubble.test.tsx` |
| CH-14 | ChatHeader | Mode switch by click and arrow keys | F | Radio state changes and focus follows (roving tabindex) | `__tests__/components/chat/ChatHeader.test.tsx` |
| CH-15 | Chat E2E | Send, stream, reload | F | Mock reply streams and survives a page reload | `tests/e2e/chat.spec.ts` |
| CH-16 | Chat E2E | Shift+Enter and Stop in a real browser | F | Two lines are kept and Stop returns to Send | `tests/e2e/chat.spec.ts` |

### 2.2 Streaming and network

| ID | Module | Scenario | Type | Expected result | Automated file |
|---|---|---|---|---|---|
| ST-01 | streamRequest | Reply arrives in several chunks | F | `onToken` is called per chunk and the promise resolves with the full text | `__tests__/lib/api.test.ts` |
| ST-02 | streamRequest | Multi-byte characters split across chunks | E | Text is rebuilt exactly, with no `U+FFFD` | `__tests__/lib/api.test.ts` |
| ST-03 | streamRequest | Stream ends partway through a character (F4) | E | Decoder is flushed and the tail isn't silently lost | `__tests__/lib/api.test.ts` |
| ST-04 | streamRequest | Byte-by-byte stream; empty body | E | Correct text; `""` | `__tests__/lib/api.test.ts` |
| ST-05 | streamRequest | Hostile prompt (quotes, NUL, `</script>`, U+2028) | S | Body is valid JSON that round-trips exactly | `__tests__/lib/api.test.ts` |
| ST-06 | streamRequest | Body over 1 MB, counted in bytes (F5) | E | `RequestTooLargeError`, and `fetch` is never called | `__tests__/lib/api.test.ts` |
| ST-07 | streamRequest | HTTP 400, 413 or 502 with a message; 500 with no body | F | Rejects with the server's message, or "Request failed (500)" | `__tests__/lib/api.test.ts` |
| ST-08 | streamRequest | Network failure; drop partway through the stream | E | Rejects, and the chunks that arrived were delivered first | `__tests__/lib/api.test.ts` |
| ST-09 | streamRequest | Caller aborts, or the signal is already aborted | F | The fetch is aborted, the promise rejects, and the listener is removed | `__tests__/lib/api.test.ts` |
| ST-10 | streamRequest | Stream goes silent, or headers never arrive (F4) | E | `StreamTimeoutError` after the idle limit (fake timers) | `__tests__/lib/api.test.ts` |
| ST-11 | streamRequest | Slow but steady stream; timeout disabled | E | No false timeout | `__tests__/lib/api.test.ts` |
| ST-12 | streamChat / streamWebsiteBuilder | Default timeouts | E | Chat 60 s. Builder 300 s (its agent works silently for about a minute first) | `__tests__/lib/api.test.ts` |
| ST-13 | useChat | Double submit while streaming | E | Only one request is sent | `__tests__/hooks/useChat.test.ts` |
| ST-14 | useChat | Server error / stream drop | F | Reply says "Something went wrong: …" and is marked `error` | `__tests__/hooks/useChat.test.ts` |
| ST-15 | useChat | Stop with partial text, or before any text | F | Partial text is kept with no error; "_Stopped._" if there was no text | `__tests__/hooks/useChat.test.ts` |
| ST-16 | useChat / page | Switching chats while a reply streams | E | The stream is aborted and the other chat is unchanged | `__tests__/hooks/useChat.test.ts`, `__tests__/app/page.test.tsx` |
| ST-17 | useChat | Follow-up message | F | Full history is sent, without replies that failed | `__tests__/hooks/useChat.test.ts` |

### 2.3 Persistence

| ID | Module | Scenario | Type | Expected result | Automated file |
|---|---|---|---|---|---|
| PS-01 | storage | Save and load round trip | F | Identical data, and `pending` is never stored | `__tests__/lib/storage.test.ts` |
| PS-02 | storage | Corrupt JSON, or a value that isn't an array (F2) | E | `[]`, with no crash | `__tests__/lib/storage.test.ts` |
| PS-03 | storage | Invalid conversations or messages mixed in (F2) | E | Invalid items are dropped and valid ones kept | `__tests__/lib/storage.test.ts` |
| PS-04 | storage | Older data missing fields | E | Title "New chat" and dates filled in | `__tests__/lib/storage.test.ts` |
| PS-05 | storage | Invalid `fileOps`; duplicate ids | E | Filtered out; first copy kept | `__tests__/lib/storage.test.ts` |
| PS-06 | storage | `QuotaExceededError` on save (F1) | E | Returns `false` and doesn't throw | `__tests__/lib/storage.test.ts` |
| PS-07 | storage | Storage blocked (`SecurityError`) | E | Reads fall back and removes don't throw | `__tests__/lib/storage.test.ts` |
| PS-08 | storage | Builder files: round trip, corrupt data, values that aren't strings | E | Per-chat files; `{}` on bad data | `__tests__/lib/storage.test.ts` |
| PS-09 | useChat | First mount with saved data | E | Restores the chats, and every write carries identical data (never `[]` over saved chats) | `__tests__/hooks/useChat.test.ts` |
| PS-10 | useChat / page | Remount or reload | F | Conversation is restored | `__tests__/hooks/useChat.test.ts`, `__tests__/app/page.test.tsx` |
| PS-11 | useChat | Storage full while chatting (F1) | E | Chat keeps working | `__tests__/hooks/useChat.test.ts` |
| PS-12 | useChat | Rename (trimmed; blank refused), delete (removes the chat's files) | F | Storage updated | `__tests__/hooks/useChat.test.ts` |
| PS-13 | Sidebar / SplitHandle | Collapsed state and panel width saved; storage full | E | Saved across mounts. When storage is full the value is kept in memory | `__tests__/components/sidebar/Sidebar.test.tsx`, `__tests__/components/workspace/SplitHandle.test.tsx` |
| PS-14 | SplitHandle | Saved width is junk, negative or too small | E | Falls back to the default 440 px | `__tests__/components/workspace/SplitHandle.test.tsx` |

### 2.4 Sidebar and conversation management

| ID | Module | Scenario | Type | Expected result | Automated file |
|---|---|---|---|---|---|
| SB-01 | groups | Date buckets at the midnight boundary; newest first | F | Today, Yesterday, Previous 7 Days, Older | `__tests__/components/sidebar/groups.test.ts` |
| SB-02 | groups | Search with regex characters | E | Matched literally | `__tests__/components/sidebar/groups.test.ts` |
| SB-03 | Sidebar | Select, new chat, active marker | F | Callbacks fire and `aria-current="page"` is set | `__tests__/components/sidebar/Sidebar.test.tsx` |
| SB-04 | Sidebar | Search titles and message text; clear; Escape; no matches | F | Filtered list; "No chats match your search." | `__tests__/components/sidebar/Sidebar.test.tsx` |
| SB-05 | Sidebar | Rename with Enter, cancel with Escape; delete | F | `onRename` / `onDelete` are called, or not called on cancel | `__tests__/components/sidebar/Sidebar.test.tsx` |
| SB-06 | Sidebar | Mobile drawer and Escape | F | `onClose` is called | `__tests__/components/sidebar/Sidebar.test.tsx` |

### 2.5 Website Builder and workspace

| ID | Module | Scenario | Type | Expected result | Automated file |
|---|---|---|---|---|---|
| WB-01 | builder | Parse `<file>`/`<patch>`, including partial blocks while streaming | F | Correct segments; unfinished blocks marked incomplete | `__tests__/lib/builder.test.ts` |
| WB-02 | builder | Path normalisation (`../`, absolute paths, backslashes) | S | Traversal is stripped and can't escape the site | `__tests__/lib/builder.test.ts` |
| WB-03 | builder | Apply a patch: exact match, CRLF, text not found, missing file | E | Updated, or "failed" with a reason; other files untouched | `__tests__/lib/builder.test.ts` |
| WB-04 | builder | Preview HTML: CSS/JS inlined, script order, modules, external refs | F | One self-contained document | `__tests__/lib/builder.test.ts` |
| WB-04a | builder | Page references a local CSS/JS file the site doesn't have, e.g. still streaming or `/api/chat` (F9) | S | Tag replaced by a comment; the preview never requests it from the app; a hostile path can't break out of the comment | `__tests__/lib/builder.test.ts` |
| WB-05 | builder | `</script>` inside inlined JS; hash JSON escaping | S | Can't break out of the script tag | `__tests__/lib/builder.test.ts` |
| WB-06 | useChat | Builder payload; blocks applied while streaming; files saved | F | `{prompt, fileTree, activeFiles, messages}` sent; files and pills updated live | `__tests__/hooks/useChat.test.ts` |
| WB-07 | useChat | Earlier builder replies in the history | E | Sent as summaries; full files go in `activeFiles` | `__tests__/hooks/useChat.test.ts` |
| WB-08 | useChat | Agent writes to disk and the reply has no blocks | F | Files loaded from `/api/website-files` during and after the reply | `__tests__/hooks/useChat.test.ts` |
| WB-09 | useChat | Files endpoint returns 404 (production) | E | Ignored; the reply still succeeds | `__tests__/hooks/useChat.test.ts` |
| WB-10 | Workspace | Empty, building, no `index.html` | F | Right placeholder; Download disabled | `__tests__/components/workspace/Workspace.test.tsx` |
| WB-11 | Workspace | Code tab: file order, line numbers, switching files, copy | F | `index.html` first, then root files, then folders | `__tests__/components/workspace/Workspace.test.tsx` |
| WB-12 | Workspace / zip | Download | F | `website.zip`, a valid archive with correct CRC-32s | `__tests__/components/workspace/Workspace.test.tsx`, `__tests__/lib/zip.test.ts` |
| WB-13 | Workspace | Sync fails; sync while building | E | Error shown inline; button disabled | `__tests__/components/workspace/Workspace.test.tsx` |
| WB-14 | SplitHandle | Drag, clamp, keyboard, double-click reset | F | Width 320 px up to the container width minus 360 px; saved on release | `__tests__/components/workspace/SplitHandle.test.tsx` |
| WB-15 | SplitHandle | Drag ends by any route: release, lost capture, cancel, blur, Escape, `buttons===0`, overlay | E | Overlay removed every time (no stuck cursor or dead page) | `__tests__/components/workspace/SplitHandle.test.tsx` |
| WB-16 | Builder E2E | Build, run the site's JS, patch, Code view, download | F | Works end to end in Chromium | `tests/e2e/builder.spec.ts` |
| WB-17 | Builder E2E | Real mouse drag of the divider, then reload | F | Width changes, the page stays clickable, and the width survives the reload | `tests/e2e/builder.spec.ts` |
| WB-18 | Page | Multi-turn chat, builder build, switching mid-stream | F | Integration across all components | `__tests__/app/page.test.tsx` |

### 2.6 Security

| ID | Module | Scenario | Type | Expected result | Automated file |
|---|---|---|---|---|---|
| SE-01 | MessageBubble | XSS in a user message: `<script>`, `onerror=`, `javascript:` links, `<iframe>`, `<svg onload>` | S | Rendered as text; no elements created; payload never runs | `__tests__/components/chat/MessageBubble.test.tsx` |
| SE-02 | MessageBubble / MarkdownText | Same payloads in assistant markdown and code blocks | S | Rendered as text; no `<a>`, `<img>` or `<script>` | `__tests__/components/chat/MessageBubble.test.tsx` |
| SE-03 | BuilderContent | Hostile file path in a pill | S | Shown as text | `__tests__/components/chat/MessageBubble.test.tsx` |
| SE-04 | Sidebar / format | Hostile conversation title | S | Shown as text | `__tests__/components/sidebar/Sidebar.test.tsx`, `__tests__/lib/format.test.ts` |
| SE-05 | Workspace | Preview iframe sandbox | S | `allow-scripts` set; no `allow-same-origin`, no top navigation; `srcdoc` only | `__tests__/components/workspace/Workspace.test.tsx` |
| SE-06 | Workspace | `postMessage` from another window | S | Ignored: only the preview's own `contentWindow` is trusted | `__tests__/components/workspace/Workspace.test.tsx` |
| SE-07 | Workspace | Preview asks for a missing page, a non-HTML file, `../`, `/api/…`, a malformed message | S | Ignored | `__tests__/components/workspace/Workspace.test.tsx` |
| SE-08 | Workspace | Code view of hostile HTML | S | Shown as text; never runs in the app | `__tests__/components/workspace/Workspace.test.tsx` |
| SE-09 | Preview guard | Links to `/api` or pages that don't exist; form submits; `form.submit()` | S | Blocked with a notice; the app is never loaded inside the preview | `__tests__/lib/previewGuard.test.ts`, `tests/e2e/preview-security.spec.ts` |
| SE-10 | Preview guard | External link | S | New tab via `noopener,noreferrer`; `window.opener` is `null` | `__tests__/lib/previewGuard.test.ts`, `tests/e2e/preview-security.spec.ts` |
| SE-11 | Preview E2E | Script `location.href='/'`, `top.location`, `parent.localStorage` | S | The app's UI never appears in the preview; the parent can't be read or navigated | `tests/e2e/preview-security.spec.ts` |
| SE-12 | next.config | The app inside a frame | S | `frame-ancestors 'none'` and `X-Frame-Options: DENY` on every page | `tests/e2e/chat.spec.ts` |
| SE-13 | readJsonBody | Body over 1 MB by `Content-Length`, by streaming without one, or with an understated length (F5) | S | 413, with the limit enforced while reading, not only from the header | `__tests__/app/api/readJsonBody.test.ts` |
| SE-14 | `/api/chat` | Malformed body: wrong roles, content that isn't a string, nulls, bad JSON | S | 400 | `__tests__/app/api/chat.route.test.ts`, `tests/e2e/chat.spec.ts` |
| SE-15 | `/api/website-builder` | Malformed body: bad `fileTree`, `activeFiles` or `messages`; files over the 1 MB limit | S | 400 / 413 | `__tests__/app/api/website-builder.route.test.ts` |
| SE-16 | API routes (SSRF) | Upstream URL | S | Comes only from the server's `AI_BACKEND_URL`; nothing in the request can change it; trailing slashes are normalised | `__tests__/app/api/website-builder.route.test.ts`, `__tests__/app/api/chat.route.test.ts` |
| SE-17 | API routes | Backend down or erroring | F | 502 with a fixed message; no stack traces | `__tests__/app/api/*.route.test.ts` |
| SE-18 | Mock builder | Prompt with HTML | S | Escaped in the generated page | `__tests__/app/api/website-builder.route.test.ts` |
| SE-19 | `/api/website-files` | Outside development (F3) | S | 404, and the disk is never read | `__tests__/app/api/website-files.route.test.ts` |
| SE-20 | `/api/website-files` | Dotfiles (`.env`), `.git`, `node_modules`, binaries, files over 1 MB, symlinks out of the folder | S | Not served | `__tests__/app/api/website-files.route.test.ts` |
| SE-20a | Build | Server bundle trace for `/api/website-files` (F10) | S | No `.env` or `src/` files traced into the server output; `npm run build` prints no tracing warning | Manual check: `.next/server/app/api/website-files/route.js.nft.json` |
| SE-21 | storage | Secret exposure | S | Only `quickops-ai:*` keys; no backend URL, keys or tokens in `localStorage` | `__tests__/lib/storage.test.ts` |

---

## 3. Security findings and mitigations

### Findings

| # | Severity | Finding | Fix | Status | Tests |
|---|---|---|---|---|---|
| **F1** | Medium | A full or blocked `localStorage` threw from `setItem` and crashed the app; a crash loop could lose the current chat. | `safeGetItem`/`safeSetItem`/`safeRemoveItem` in `src/lib/storage.ts`. Saves return `false` instead of throwing. Sidebar and split width fall back to memory. | **Fixed** | PS-06, PS-07, PS-11, PS-13 |
| **F2** | Medium | Stored data was trusted. A wrong-shaped value (an old version, a manual edit, another script) crashed the app on load. | Runtime validators `toConversation`/`toMessage`/`toFileOp`: drop bad items, fill missing fields, drop duplicate ids, never restore `pending`. | **Fixed** | PS-02 to PS-05, PS-08 |
| **F3** | High | `/api/website-files` read the server's disk in every environment. A production deployment would have exposed whatever sat in `generated_websites/`. | Answers only when `NODE_ENV === "development"`; 404 otherwise, before touching the disk. It already skipped dotfiles, symlinks, binaries and large files. | **Fixed** | SE-19, SE-20 |
| **F4** | Medium | Streams had no timeout: a hung backend left the UI on "generating…" forever. The UTF-8 decoder was never flushed, so a character cut off at the end of a stream was lost. | Idle timer on the response headers and every read, `StreamTimeoutError` (chat 60 s, builder 300 s), `decoder.decode()` at the end. | **Fixed** | ST-03, ST-10 to ST-12 |
| **F5** | Medium | No size limits: any client could send unbounded bodies through the proxy routes to the backend (memory and cost). | `readJsonBody()` caps bodies at 1 MB and returns 413, enforced while reading. The client refuses requests over the cap before sending, and the composer limits prompts to 50,000 characters with a visible counter. | **Fixed** | ST-06, SE-13, SE-15, CH-06, CH-07 |
| **F6** | Low | The preview's sandbox includes `allow-popups-to-escape-sandbox`, so a page a generated site opens in a new tab runs unsandboxed. | Kept on purpose, so external links in a generated site work as normal tabs. Limits: links open only when the user clicks; the guard opens them with `noopener,noreferrer`; the preview has no `allow-same-origin`, so neither it nor its tabs can reach the app's origin, storage or cookies. | **Accepted risk** | SE-05, SE-10 |
| **F7** | Low (privacy) | `ChatInput` printed every prompt to the browser console. | Removed. | **Fixed** | CH-08 |
| **F8** | High (dependency) | `npm audit` reported a **critical** advisory against `next@16.2.6`, which ships to production (fixed in 16.4.5+). | Upgraded `next` and `eslint-config-next` to **16.5.3**. The critical production advisory is cleared, and the build, coverage, E2E, `tsc` and lint all pass on the new version. A follow-up `npm audit fix` (without `--force`; lockfile only, within existing version ranges) cleared the remaining moderate production advisory (`baseline-browser-mapping`) and all 14 dev-tooling advisories. `npm audit` now reports 0 vulnerabilities, and the build and test suite pass on the updated lockfile. | **Resolved** | Full pipeline |
| **F9** | Low | Found during the F8 run. While a reply streams, `index.html` can arrive before its CSS/JS. The preview kept those `<link>`/`<script>` tags, and because a `srcdoc` page resolves relative URLs against the app, the iframe requested them from the app's server (404s, and a site could point one at `/api/…`). | `buildPreviewHtml` replaces a local stylesheet or script the site doesn't have with an HTML comment. External URLs are unchanged. | **Fixed** | WB-04a, `tests/e2e/builder.spec.ts` (fails on 404 console errors) |
| **F10** | Medium | Found during the F8 run. `npm run build` warned that the runtime folder path in `/api/website-files` made Turbopack trace the whole project, which could put `.env` and source files in the deployed server output. | Marked the path `turbopackIgnore` (the route is development-only). The trace now has 110 files and none of them is `.env` or under `src/`. | **Fixed** | SE-20a |

### Areas checked and found sound

- **No raw HTML sinks.** The app has no `dangerouslySetInnerHTML`, `innerHTML` or `eval`. All model and user text renders through React as text, and the markdown renderer builds elements itself rather than parsing HTML. (SE-01 to SE-04)
- **No secrets in the client.** There are no `NEXT_PUBLIC_*` variables. `AI_BACKEND_URL` is read only on the server. `localStorage` holds only chats, generated files and two UI settings. (SE-21)
- **No SSRF from requests.** The upstream URL comes only from the server's environment; nothing in a request body can point the proxy elsewhere. (SE-16)
- **Isolated preview.** Generated sites run in an opaque-origin `srcdoc` iframe. The navigation guard keeps them from loading the app in the frame, and `frame-ancestors 'none'` plus `X-Frame-Options: DENY` stop it at the browser level if the guard is bypassed. (SE-05 to SE-12)
- **Path safety.** The builder normalises paths and strips `../`; the files route won't follow symlinks or serve hidden files. (WB-02, SE-20)

### Out of scope

- The FastAPI backend and its agent tools: they weren't changed or tested here.
- Authentication: the app has no accounts yet ("Guest"). Once it does, the proxy routes will need auth and rate limiting.
- A full Content-Security-Policy for the app itself. Only `frame-ancestors` is set today. A strict `script-src` is worth adding in a later pass.

---

## 4. How to run and extend

### Run

From `frontend/`:

```bash
npm run test:run        # all unit, component, hook, route and integration tests (~2 s)
npm test                # same, in watch mode
npm run test:coverage   # with coverage; HTML report in coverage/index.html
npm run test:e2e        # Playwright: starts `next dev` on port 3100 with the mock backend
npx playwright show-report   # after an E2E run
```

First-time E2E setup: run `npx playwright install chromium`.

Notes:
- The E2E server always uses the built-in mocks: `AI_BACKEND_URL=""`, and an empty temporary folder for generated sites. Your `.env` and `generated_websites/` are never used.
- The E2E server runs on port 3100 so it doesn't clash with `npm run dev` on 3000. Next.js may still refuse a second dev server in the same folder, so stop `npm run dev` before `npm run test:e2e` if it complains.
- Coverage thresholds (90% statements and lines, 85% branches and functions) make `test:coverage` fail if coverage drops.

### Add a test

1. **Put it next to its subject.** `src/lib/x.ts` → `__tests__/lib/x.test.ts`; a component → `__tests__/components/<folder>/<Name>.test.tsx`; an API route → `__tests__/app/api/<name>.route.test.ts`, starting with `// @vitest-environment node`. jsdom's `AbortSignal` breaks undici's `fetch`.
2. **Mock the network at `fetch`:**
   ```ts
   import { mockFetch, streamResponse, splitBytes, errorResponse } from "../helpers/streams";
   mockFetch(() => streamResponse(["Hel", { delayMs: 50 }, "lo"]));            // slow stream
   mockFetch(() => streamResponse(splitBytes("Café ☕", [4, 7])));              // split UTF-8
   mockFetch(() => streamResponse(["part"], { failWith: new TypeError("x") })); // drop mid-stream
   mockFetch(() => streamResponse([], { hang: true }));                         // hung backend
   mockFetch(() => errorResponse(502, "Backend down"));
   ```
   Branch on the URL when a flow makes several calls; the builder also polls `/api/website-files`.
3. **Query by role and name:** `screen.getByRole("button", { name: "Send message" })`. If you can't, fix the component's accessibility.
4. **Expect a console message?** Call `allowConsole()` from `__tests__/helpers/console.ts` in that test. Otherwise the test fails on any console error or warning.
5. **Timers:** `vi.useFakeTimers()` with `await vi.advanceTimersByTimeAsync(ms)`. The setup restores real timers after each test.
6. **E2E:** import `test`, `expect`, `composer` and `stubBuilder` from `tests/e2e/fixtures.ts`, not from `@playwright/test`. That keeps the external-host block and the console check. Include the `consoleErrors` fixture in the test's arguments so the check runs. To test a specific generated site, `stubBuilder(page, '<file path="index.html">…</file>')`.
7. **Add a row** to the matrix above with the next ID in its section.

### When a finding is fixed or added

Update the findings table in section 3, and add or link tests that would fail if the fix were reverted.
