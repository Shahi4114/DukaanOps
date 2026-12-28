// @vitest-environment node
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { vi } from "vitest";
import { GET } from "@/app/api/website-files/route";

let root: string;
let outside: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qo-site-"));
  outside = mkdtempSync(path.join(tmpdir(), "qo-outside-"));
  vi.stubEnv("GENERATED_WEBSITES_DIR", root);
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

const put = (rel: string, content: string | Buffer) => {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), content);
};
const files = async () => ((await (await GET()).json()) as { files: Record<string, string> }).files;

describe("GET /api/website-files", () => {
  it("F3: returns 404 outside development, without reading the disk", async () => {
    put("index.html", "secret");
    for (const env of ["production", "test"]) {
      vi.stubEnv("NODE_ENV", env);
      const res = await GET();
      expect(res.status).toBe(404);
      expect(await res.text()).not.toContain("secret");
    }
  });

  it("returns the site's text files with forward-slash paths", async () => {
    put("index.html", "<h1>Hi</h1>");
    put("css/styles.css", "h1{}");
    put("js/app.js", "x");
    expect(await files()).toEqual({ "index.html": "<h1>Hi</h1>", "css/styles.css": "h1{}", "js/app.js": "x" });
  });

  it("is never cached", async () => {
    expect((await GET()).headers.get("cache-control")).toBe("no-store");
  });

  it("returns {} when the folder doesn't exist", async () => {
    vi.stubEnv("GENERATED_WEBSITES_DIR", path.join(root, "missing"));
    expect(await files()).toEqual({});
  });

  it("skips hidden files, dependency folders and binary files", async () => {
    put("index.html", "ok");
    put(".env", "AI_KEY=secret");
    put(".git/config", "x");
    put("node_modules/lib/index.js", "x");
    put("__pycache__/m.js", "x");
    put("logo.png", Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    put("notes.py", "print()");
    expect(Object.keys(await files())).toEqual(["index.html"]);
  });

  it("skips files over 1 MB", async () => {
    put("index.html", "ok");
    put("huge.js", "x".repeat(1024 * 1024 + 1));
    expect(Object.keys(await files())).toEqual(["index.html"]);
  });

  it("does not follow symlinks out of the folder", async () => {
    writeFileSync(path.join(outside, "secret.txt"), "TOP SECRET");
    mkdirSync(path.join(outside, "dir"));
    writeFileSync(path.join(outside, "dir", "a.html"), "TOP SECRET");
    put("index.html", "ok");
    symlinkSync(path.join(outside, "secret.txt"), path.join(root, "link.txt"));
    symlinkSync(path.join(outside, "dir"), path.join(root, "linkdir"));
    const result = await files();
    expect(Object.keys(result)).toEqual(["index.html"]);
    expect(JSON.stringify(result)).not.toContain("TOP SECRET");
  });
});
