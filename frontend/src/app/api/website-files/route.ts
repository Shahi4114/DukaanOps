import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * GET /api/website-files
 * Returns: { files: Record<string, string> } — the website the backend agent
 * wrote to disk with its tools (create_file, write_file, edit_file).
 *
 * The FastAPI backend writes into ./generated_websites relative to where it
 * runs (the repo root). This app runs from frontend/, so by default that's
 * ../generated_websites. Set GENERATED_WEBSITES_DIR to point elsewhere.
 *
 * Read-only, text files only. Development only: it needs this app and the
 * backend on one disk, and must never expose a server folder in production,
 * so any other NODE_ENV gets 404.
 */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Read per request, so the folder can change without a restart (and in tests).
 * turbopackIgnore: this path is only known at runtime, and without the hint the
 * build traces the whole project (.env included) into the server output.
 */
const rootDir = () =>
  path.resolve(
    /*turbopackIgnore: true*/ process.env.GENERATED_WEBSITES_DIR ??
      path.join(/*turbopackIgnore: true*/ process.cwd(), "..", "generated_websites"),
  );

const TEXT_EXTENSIONS = new Set([
  ".html", ".htm", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".md", ".xml", ".webmanifest",
]);
const MAX_FILE_BYTES = 1024 * 1024; // 1 MB
const MAX_TOTAL_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_FILES = 200;
const SKIP_DIRS = new Set(["node_modules", ".git", "__pycache__"]);

export async function GET() {
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });

  const ROOT = rootDir();
  const files: Record<string, string> = {};
  let total = 0;

  async function walk(dir: string) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return; // Folder missing: nothing generated yet.
    }

    for (const entry of entries) {
      if (Object.keys(files).length >= MAX_FILES || entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (!full.startsWith(ROOT + path.sep)) continue;

      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(full);
        continue;
      }
      // Regular files only: no symlinks that could point outside the folder.
      if (!entry.isFile() || !TEXT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;

      const info = await lstat(full).catch(() => null);
      if (!info?.isFile() || info.size > MAX_FILE_BYTES || total + info.size > MAX_TOTAL_BYTES) continue;

      total += info.size;
      files[path.relative(ROOT, full).split(path.sep).join("/")] = await readFile(full, "utf8");
    }
  }

  await walk(ROOT);

  return Response.json({ files }, { headers: { "Cache-Control": "no-store" } });
}
