export type Role = "user" | "assistant";

export type Message = {
  id: string;
  role: Role;
  content: string;
  createdAt: string;
  /** True while the assistant reply is still streaming in. */
  pending?: boolean;
  /** Set when the request for this reply failed. */
  error?: boolean;
  /** Builder replies: what each <file>/<patch> block did, in order. */
  fileOps?: FileOpResult[];
};

/** The outcome of one <file> or <patch> block in a builder reply. */
export type FileOpResult = { path: string; action: "created" | "updated" | "failed"; reason?: string };

export type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
};

/** The shape sent to /api/chat and on to the AI backend. */
export type ChatRequestMessage = Pick<Message, "role" | "content">;

/** Which experience the composer is in. */
export type ChatMode = "chat" | "builder";

/** A generated website: path (e.g. "css/styles.css") → file contents. */
export type SiteFiles = Record<string, string>;

/** The body sent to /api/website-builder and on to the backend. */
export type WebsiteBuilderRequest = {
  prompt: string;
  fileTree: string[];
  activeFiles: SiteFiles;
  /**
   * Prior turns plus this prompt. The current backend's /website-builder
   * reads `messages` (its ChatRequest model); extra fields are ignored there.
   */
  messages: ChatRequestMessage[];
};
