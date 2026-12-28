import type { FileOpResult, SiteFiles } from "../types/chat";

/* ------------------------------------------------------------------ */
/* Parsing                                                             */
/* ------------------------------------------------------------------ */

export type PatchHunk = { search: string; replace: string };

export type BuilderOp =
  | { kind: "file"; path: string; content: string; complete: boolean }
  | { kind: "patch"; path: string; hunks: PatchHunk[]; complete: boolean };

export type Segment = { type: "text"; text: string } | { type: "op"; op: BuilderOp; index: number };

/** What applying one op did, for the file-status pills. */
export type OpResult = FileOpResult;

const OPEN_TAG = /<(file|patch)\s+path\s*=\s*(["'])(.*?)\2\s*>/g;
// A tag cut off by the end of a streamed chunk: hide it until it completes.
const PARTIAL_TAG = /<(?:f(?:i(?:le?)?)?|p(?:a(?:t(?:ch?)?)?)?|(?:file|patch)\s[^<>]*)?$/;
const HUNK = /<<<SEARCH\r?\n([\s\S]*?)\r?\n===\r?\n([\s\S]*?)\r?\n?>>>REPLACE/g;

/**
 * Splits streamed builder output into prose and <file>/<patch> blocks.
 * Works on partial text: a block without its closing tag yet comes back
 * with `complete: false`.
 */
export function parseBuilderOutput(text: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  let index = 0;
  OPEN_TAG.lastIndex = 0;

  for (let m = OPEN_TAG.exec(text); m; m = OPEN_TAG.exec(text)) {
    const [openTag, kind, , rawPath] = m;
    pushText(segments, text.slice(cursor, m.index));

    const bodyStart = m.index + openTag.length;
    const close = `</${kind}>`;
    const end = text.indexOf(close, bodyStart);
    const complete = end !== -1;
    const body = text.slice(bodyStart, complete ? end : undefined);
    const path = normalizePath(rawPath);

    const op: BuilderOp =
      kind === "file"
        ? { kind: "file", path, content: cleanFileBody(body), complete }
        : { kind: "patch", path, hunks: parseHunks(body), complete };
    segments.push({ type: "op", op, index: index++ });

    if (!complete) return segments;
    cursor = end + close.length;
    OPEN_TAG.lastIndex = cursor;
  }

  pushText(segments, text.slice(cursor).replace(PARTIAL_TAG, ""));
  return segments;
}

function pushText(segments: Segment[], text: string) {
  if (text.trim()) segments.push({ type: "text", text });
}

function parseHunks(body: string): PatchHunk[] {
  const hunks: PatchHunk[] = [];
  HUNK.lastIndex = 0;
  for (let m = HUNK.exec(body); m; m = HUNK.exec(body)) hunks.push({ search: m[1], replace: m[2] });
  return hunks;
}

/** Drops the newline after the open tag and before the close tag, and a wrapping ``` fence. */
function cleanFileBody(body: string) {
  let s = body.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
  const fenced = s.match(/^\s*```[\w-]*\r?\n([\s\S]*?)\r?\n```\s*$/);
  if (fenced) s = fenced[1];
  return s;
}

export function normalizePath(p: string) {
  const out: string[] = [];
  for (const part of p.trim().replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

/* ------------------------------------------------------------------ */
/* Applying                                                            */
/* ------------------------------------------------------------------ */

/**
 * Applies every complete op in `text` to a copy of `base`, in order.
 * Incomplete blocks (still streaming) are left out until they close.
 */
export function applyBuilderOutput(base: SiteFiles, text: string): { files: SiteFiles; results: OpResult[] } {
  const files: SiteFiles = { ...base };
  const results: OpResult[] = [];

  for (const seg of parseBuilderOutput(text)) {
    if (seg.type !== "op" || !seg.op.complete) continue;
    const { op } = seg;

    if (op.kind === "file") {
      results.push({ path: op.path, action: op.path in files ? "updated" : "created" });
      files[op.path] = op.content;
      continue;
    }

    const current = files[op.path];
    if (current === undefined) {
      results.push({ path: op.path, action: "failed", reason: "File doesn't exist" });
      continue;
    }
    if (op.hunks.length === 0) {
      results.push({ path: op.path, action: "failed", reason: "Patch has no SEARCH/REPLACE block" });
      continue;
    }

    let next = current;
    let failed = 0;
    for (const h of op.hunks) {
      const patched = replaceOnce(next, h.search, h.replace);
      if (patched === null) failed++;
      else next = patched;
    }
    files[op.path] = next;
    results.push(
      failed
        ? { path: op.path, action: "failed", reason: `${failed} of ${op.hunks.length} edits didn't match` }
        : { path: op.path, action: "updated" },
    );
  }

  return { files, results };
}

/** Exact match first; then a match that ignores trailing whitespace and line endings. */
function replaceOnce(source: string, search: string, replace: string): string | null {
  const at = source.indexOf(search);
  if (at !== -1) return source.slice(0, at) + replace + source.slice(at + search.length);

  const norm = (s: string) => s.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "");
  const srcLines = norm(source).split("\n");
  const findLines = norm(search).split("\n");
  if (!findLines.join("").trim()) return null;

  for (let i = 0; i + findLines.length <= srcLines.length; i++) {
    if (findLines.every((l, j) => srcLines[i + j] === l)) {
      return [...srcLines.slice(0, i), ...replace.split("\n"), ...srcLines.slice(i + findLines.length)].join("\n");
    }
  }
  return null;
}

/**
 * Replaces each block with a one-line note, for sending earlier turns back
 * to the model: the files themselves already go in `activeFiles`.
 */
export function summarizeBuilderOutput(text: string) {
  return parseBuilderOutput(text)
    .map((s) => (s.type === "text" ? s.text.trim() : `[${s.op.kind === "file" ? "Wrote" : "Patched"} ${s.op.path}]`))
    .join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Preview                                                             */
/* ------------------------------------------------------------------ */

const ATTR = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))?.slice(1).find((v) => v !== undefined);

/**
 * The sandbox has no origin, so the generated site's localStorage would
 * throw. Give it an in-memory one instead.
 */
const STORAGE_SHIM = `<script>(function(){try{window.localStorage.length}catch(e){var d={},s={getItem:function(k){return k in d?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}};try{Object.defineProperty(window,"localStorage",{value:s});Object.defineProperty(window,"sessionStorage",{value:s})}catch(_){}}})();</script>`;

/** Message the preview posts to the workspace to open another page of the site. */
export const PREVIEW_NAVIGATE = "quickops-preview:navigate";
export type PreviewNavigateMessage = { type: typeof PREVIEW_NAVIGATE; path: string; hash: string };

/**
 * Keeps every navigation inside the generated site. A srcdoc document resolves
 * links against the *parent's* URL, so without this "#contact" would load
 * http://localhost:3000/#contact (this app) inside the preview.
 *  - "#id" links scroll within the page
 *  - links to other pages of the site ask the workspace to show that page
 *  - external links open in a new tab
 *  - anything else (/, /api/…, missing pages) is blocked
 *  - forms never really submit (the site's own submit handlers still run)
 */
function navGuard(page: string, pages: string[], hash: string) {
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
  return `<script>(function(){
var PAGE=${json(page)},PAGES=${json(pages)},HASH=${json(hash)},BASE="https://preview.invalid/";
function toast(msg){var t=document.createElement("div");t.textContent=msg;t.setAttribute("role","status");t.style.cssText="position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;max-width:90vw;padding:8px 14px;border-radius:10px;background:rgba(20,20,22,.92);color:#fff;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3);pointer-events:none";(document.body||document.documentElement).appendChild(t);setTimeout(function(){t.remove()},2600)}
function scrollToHash(h){if(!h||h==="#"||h==="#top"){var top=document.getElementById("top");top?top.scrollIntoView({behavior:"smooth"}):window.scrollTo({top:0,behavior:"smooth"});return}var id;try{id=decodeURIComponent(h.slice(1))}catch(_){id=h.slice(1)}var el=document.getElementById(id)||document.getElementsByName(id)[0];if(el)el.scrollIntoView({behavior:"smooth",block:"start"})}
document.addEventListener("click",function(e){if(e.defaultPrevented)return;var a=e.target&&e.target.closest&&e.target.closest("a[href],area[href]");if(!a)return;var raw=(a.getAttribute("href")||"").trim();if(/^javascript:/i.test(raw))return;e.preventDefault();if(raw.charAt(0)==="#"){scrollToHash(raw);return}var u;try{u=new URL(raw,BASE+PAGE)}catch(_){return}if(u.origin+"/"===BASE){var p=decodeURIComponent(u.pathname).replace(/^[/]+/,"");if(p===""||p.slice(-1)==="/")p+="index.html";if(p===PAGE){scrollToHash(u.hash);return}if(PAGES.indexOf(p)>=0){parent.postMessage({type:${json(PREVIEW_NAVIGATE)},path:p,hash:u.hash},"*");return}toast("\u201c"+raw+"\u201d isn\u2019t part of this site");return}window.open(u.href,"_blank","noopener,noreferrer")},false);
window.addEventListener("submit",function(e){if(!e.defaultPrevented){e.preventDefault();toast("Forms don\u2019t submit in the preview")}});
HTMLFormElement.prototype.submit=function(){toast("Forms don\u2019t submit in the preview")};
if(HASH)document.addEventListener("DOMContentLoaded",function(){scrollToHash(HASH)});
})();</script>`;
}

/**
 * Turns the site into one HTML document for <iframe srcDoc>: local
 * stylesheets and scripts referenced by index.html are inlined.
 * Returns null when there's no HTML page yet.
 */
export function buildPreviewHtml(files: SiteFiles, page?: string, hash = ""): string | null {
  const pages = Object.keys(files).filter((p) => /\.html?$/i.test(p));
  const entry = page && pages.includes(page) ? page : "index.html" in files ? "index.html" : pages[0];
  if (!entry) return null;

  const dir = entry.includes("/") ? entry.slice(0, entry.lastIndexOf("/") + 1) : "";
  const isExternal = (ref: string) => /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref); // URL or anchor
  const localPath = (ref: string) => {
    const clean = ref.split(/[?#]/)[0];
    return normalizePath(clean.startsWith("/") ? clean : dir + clean);
  };
  const resolve = (ref: string | undefined) => {
    if (!ref || isExternal(ref)) return null;
    const path = localPath(ref);
    return path in files ? path : null;
  };
  // A srcdoc page resolves relative URLs against this app, so a local file
  // the site doesn't have (yet: it may still be streaming in) would be
  // requested from the app's own server. Leave a comment in its place instead.
  const missing = (ref: string | undefined) =>
    ref && !isExternal(ref) ? `<!-- ${localPath(ref).replace(/--/g, "")} not in this site yet -->` : null;

  let html = files[entry];

  // <link rel="stylesheet" href="css/styles.css"> → <style>…</style>
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    if (!/\brel\s*=\s*["']?[^"'>]*stylesheet/i.test(tag)) return tag;
    const path = resolve(ATTR(tag, "href"));
    if (!path) return missing(ATTR(tag, "href")) ?? tag;
    const media = ATTR(tag, "media");
    return `<style data-file="${path}"${media ? ` media="${media}"` : ""}>\n${files[path].replace(/<\/style/gi, "<\\/style")}\n</style>`;
  });

  // <script src="js/app.js"></script> → inline. Deferred and async scripts
  // would run too early once inlined, so they move to the end of <body>,
  // where a deferred script would have run.
  const deferred: string[] = [];
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (tag, attrs: string) => {
    const path = resolve(ATTR(tag, "src"));
    if (!path) return missing(ATTR(tag, "src")) ?? tag;
    const type = ATTR(tag, "type");
    const isModule = type === "module";
    const inline = `<script data-file="${path}"${type ? ` type="${type}"` : ""}>\n${files[path].replace(/<\/script/gi, "<\\/script")}\n</script>`;
    if (!isModule && /\b(defer|async)\b/i.test(attrs)) {
      deferred.push(inline);
      return "";
    }
    return inline;
  });

  if (deferred.length) {
    const tail = deferred.join("\n");
    html = /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${tail}\n</body>`) : html + tail;
  }

  // Before the site's own scripts, so its handlers see the guard's state.
  const head = `${STORAGE_SHIM}\n${navGuard(entry, pages, hash)}`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => `${h}\n${head}`) : head + html;
}

/** What changed from `before` to `after`, as file-status results (unchanged files left out). */
export function diffFiles(before: SiteFiles, after: SiteFiles): OpResult[] {
  return Object.keys(after)
    .filter((p) => before[p] !== after[p])
    .sort()
    .map((p) => ({ path: p, action: p in before ? "updated" : "created" }));
}
