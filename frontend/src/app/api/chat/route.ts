import type { ChatRequestMessage } from "../../../types/chat";
import { readJsonBody } from "../../../lib/server/readJsonBody";

/**
 * POST /api/chat
 * Body: { messages: { role: "user" | "assistant", content: string }[] }
 * Returns: a text/plain stream of the assistant's reply.
 * Bodies over 1 MB are refused with 413.
 *
 * If AI_BACKEND_URL is set, the request is forwarded there. The backend may
 * answer with a text stream, or with JSON like { "reply": "..." }.
 * Without it, a mock reply is streamed so the UI can be developed alone.
 */
export async function POST(req: Request) {
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;

  const messages = (body.data as { messages?: unknown } | null)?.messages;
  if (!isMessages(messages)) {
    return new Response('Body must be { messages: [{ role: "user" | "assistant", content: string }, ...] }', {
      status: 400,
    });
  }

  const backend = process.env.AI_BACKEND_URL;
  
  if (backend) return forward(backend, messages, req.signal);
  return mockStream(messages);
}

function isMessages(v: unknown): v is ChatRequestMessage[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every(
      (m) =>
        !!m &&
        typeof m === "object" &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string",
    )
  );
}

async function forward(url: string, messages: ChatRequestMessage[], signal: AbortSignal) {
  try {
    const upstream = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal,
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => "");
      return new Response(detail || `AI backend error (${upstream.status})`, { status: 502 });
    }

    if (upstream.headers.get("content-type")?.includes("application/json")) {
      const data = await upstream.json();
      const text = data.reply ?? data.content ?? data.message ?? JSON.stringify(data);
      return textResponse(String(text));
    }

    return new Response(upstream.body, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
    });
  } catch {
    return new Response("Could not reach the AI backend.", { status: 502 });
  }
}

function mockStream(messages: ChatRequestMessage[]) {
  const last = messages[messages.length - 1]?.content ?? "";
  const reply =
    `This is a mock reply — set \`AI_BACKEND_URL\` in \`.env.local\` to connect a real model.\n\n` +
    `You said:\n\n> ${last.split("\n").join("\n> ")}\n\n` +
    "Code blocks render too:\n\n```ts\nconst answer = await ask(\"hello\");\n```";

  const encoder = new TextEncoder();
  const words = reply.split(/(\s+)/);
  const stream = new ReadableStream({
    async start(controller) {
      for (const w of words) {
        controller.enqueue(encoder.encode(w));
        await new Promise((r) => setTimeout(r, 18));
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

const textResponse = (text: string) =>
  new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
