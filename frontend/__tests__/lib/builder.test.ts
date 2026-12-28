import {
  applyBuilderOutput,
  buildPreviewHtml,
  diffFiles,
  normalizePath,
  parseBuilderOutput,
  PREVIEW_NAVIGATE,
  summarizeBuilderOutput,
} from "@/lib/builder";

const site = (extra = "") =>
  [
    "Here is your site.",
    '<file path="index.html">',
    '<!DOCTYPE html><html><head><link rel="stylesheet" href="css/styles.css"></head>',
    '<body><h1>Hi</h1><script src="./js/app.js" defer></script></body></html>',
    "</file>",
    '<file path="css/styles.css">',
    "h1 { color: red; }",
    "</file>",
    '<file path="js/app.js">',
    'console.log("ready");',
    "</file>",
    extra,
    "Done.",
  ].join("\n");

describe("parseBuilderOutput", () => {
  it("splits prose and blocks in order", () => {
    const segs = parseBuilderOutput(site());
    expect(segs.map((s) => (s.type === "text" ? "text" : `${s.op.kind}:${s.op.path}`))).toEqual([
      "text",
      "file:index.html",
      "file:css/styles.css",
      "file:js/app.js",
      "text",
    ]);
  });

  it("parses every prefix of a stream without throwing, and never shows a half-received tag", () => {
    const text = site();
    for (let i = 0; i <= text.length; i++) {
      const segs = parseBuilderOutput(text.slice(0, i));
      for (const s of segs) {
        if (s.type === "text") expect(s.text).not.toMatch(/<(f|fi|fil|file|p|pa|pat|patc|patch)(\s[^>]*)?$/);
      }
    }
  });

  it("marks a block without its closing tag as incomplete", () => {
    const segs = parseBuilderOutput('<file path="a.html">\n<p>half');
    expect(segs).toHaveLength(1);
    expect(segs[0]).toMatchObject({ type: "op", op: { kind: "file", path: "a.html", complete: false } });
  });

  it("keeps a stray < in prose", () => {
    const segs = parseBuilderOutput("if x < 5 then y");
    expect(segs).toEqual([{ type: "text", text: "if x < 5 then y" }]);
  });

  it("strips a wrapping code fence from file contents", () => {
    const [seg] = parseBuilderOutput('<file path="a.css">\n```css\nh1{}\n```\n</file>');
    expect(seg).toMatchObject({ op: { content: "h1{}" } });
  });

  it("accepts single-quoted paths", () => {
    const [seg] = parseBuilderOutput("<file path='a.js'>x</file>");
    expect(seg).toMatchObject({ op: { path: "a.js", content: "x", complete: true } });
  });

  it("parses multiple SEARCH/REPLACE hunks in one patch", () => {
    const [seg] = parseBuilderOutput(
      '<patch path="a"><<<SEARCH\none\n===\n1\n>>>REPLACE\n<<<SEARCH\ntwo\n===\n2\n>>>REPLACE</patch>',
    );
    expect(seg).toMatchObject({ op: { kind: "patch", hunks: [{ search: "one", replace: "1" }, { search: "two", replace: "2" }] } });
  });
});

describe("normalizePath (path traversal)", () => {
  it.each([
    ["./index.html", "index.html"],
    ["/css/styles.css", "css/styles.css"],
    ["a/../b.js", "b.js"],
    ["../../etc/passwd", "etc/passwd"],
    ["..\\..\\windows\\system32", "windows/system32"],
    ["a//b/./c", "a/b/c"],
  ])("%s → %s", (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });

  it("never produces a path that climbs out of the site", () => {
    for (const p of ["../x", "a/../../x", "/../../x", "./../x"]) expect(normalizePath(p)).not.toMatch(/(^|\/)\.\.(\/|$)/);
  });
});

describe("applyBuilderOutput", () => {
  it("creates files and reports each as created", () => {
    const { files, results } = applyBuilderOutput({}, site());
    expect(Object.keys(files)).toEqual(["index.html", "css/styles.css", "js/app.js"]);
    expect(results.map((r) => r.action)).toEqual(["created", "created", "created"]);
  });

  it("does not mutate the base files", () => {
    const base = { "a.txt": "old" };
    applyBuilderOutput(base, '<file path="a.txt">new</file>');
    expect(base).toEqual({ "a.txt": "old" });
  });

  it("reports an overwrite as updated", () => {
    const { results } = applyBuilderOutput({ "a.txt": "old" }, '<file path="a.txt">new</file>');
    expect(results).toEqual([{ path: "a.txt", action: "updated" }]);
  });

  it("ignores incomplete blocks until they close", () => {
    const { files } = applyBuilderOutput({}, '<file path="a.txt">partial');
    expect(files).toEqual({});
  });

  it("applies an exact patch", () => {
    const { files, results } = applyBuilderOutput(
      { "s.css": "h1 { color: red; }" },
      '<patch path="s.css"><<<SEARCH\nh1 { color: red; }\n===\nh1 { color: blue; }\n>>>REPLACE</patch>',
    );
    expect(files["s.css"]).toBe("h1 { color: blue; }");
    expect(results[0].action).toBe("updated");
  });

  it("matches a patch despite trailing whitespace and CRLF line endings", () => {
    const { files } = applyBuilderOutput(
      { "a.js": "const a = 1;   \r\nconst b = 2;\r\n" },
      '<patch path="a.js"><<<SEARCH\nconst a = 1;\nconst b = 2;\n===\nconst a = 10;\nconst b = 20;\n>>>REPLACE</patch>',
    );
    expect(files["a.js"]).toContain("const a = 10;\nconst b = 20;");
  });

  it("reports a patch to a missing file as failed", () => {
    const { results } = applyBuilderOutput({}, '<patch path="nope.css"><<<SEARCH\na\n===\nb\n>>>REPLACE</patch>');
    expect(results).toEqual([{ path: "nope.css", action: "failed", reason: "File doesn't exist" }]);
  });

  it("reports a patch whose SEARCH text isn't there as failed, leaving the file intact", () => {
    const { files, results } = applyBuilderOutput(
      { "a.js": "x" },
      '<patch path="a.js"><<<SEARCH\nnot here\n===\ny\n>>>REPLACE</patch>',
    );
    expect(files["a.js"]).toBe("x");
    expect(results[0]).toMatchObject({ action: "failed", reason: "1 of 1 edits didn't match" });
  });

  it("reports a patch without any SEARCH/REPLACE hunk as failed", () => {
    const { results } = applyBuilderOutput({ "a.js": "x" }, '<patch path="a.js">garbage</patch>');
    expect(results[0]).toMatchObject({ action: "failed", reason: "Patch has no SEARCH/REPLACE block" });
  });

  it("writes traversal paths inside the site", () => {
    const { files } = applyBuilderOutput({}, '<file path="../../../etc/passwd">x</file>');
    expect(Object.keys(files)).toEqual(["etc/passwd"]);
  });
});

describe("diffFiles", () => {
  it("lists created and updated files, sorted, and skips unchanged ones", () => {
    expect(diffFiles({ "a.css": "1", "b.js": "same" }, { "b.js": "same", "a.css": "2", "c.html": "new" })).toEqual([
      { path: "a.css", action: "updated" },
      { path: "c.html", action: "created" },
    ]);
  });
});

describe("summarizeBuilderOutput", () => {
  it("replaces blocks with one-line notes for the model's history", () => {
    expect(summarizeBuilderOutput('Intro\n<file path="a.html">x</file>\n<patch path="b.css">y</patch>')).toBe(
      "Intro\n\n[Wrote a.html]\n\n[Patched b.css]",
    );
  });
});

describe("buildPreviewHtml", () => {
  const files = applyBuilderOutput({}, site()).files;

  it("returns null without an HTML page", () => {
    expect(buildPreviewHtml({ "a.css": "x" })).toBeNull();
  });

  it("inlines local stylesheets and scripts", () => {
    const html = buildPreviewHtml(files)!;
    expect(html).toContain('<style data-file="css/styles.css">');
    expect(html).toContain("h1 { color: red; }");
    expect(html).toContain('<script data-file="js/app.js">');
    expect(html).not.toMatch(/<link[^>]+styles\.css/);
  });

  it("moves deferred scripts after the content, where they would have run", () => {
    const html = buildPreviewHtml(files)!;
    expect(html.indexOf('data-file="js/app.js"')).toBeGreaterThan(html.indexOf("<h1>Hi</h1>"));
  });

  it("keeps module scripts in place with their type", () => {
    const html = buildPreviewHtml({ "index.html": '<head><script type="module" src="m.js"></script></head>', "m.js": "x" })!;
    expect(html).toContain('<script data-file="m.js" type="module">');
  });

  it("leaves external references alone", () => {
    const html = buildPreviewHtml({
      "index.html":
        '<head><link rel="stylesheet" href="https://cdn.example/x.css"><script src="//cdn.example/x.js"></script></head>',
    })!;
    expect(html).toContain('href="https://cdn.example/x.css"');
    expect(html).toContain('src="//cdn.example/x.js"');
  });

  it("drops local files the site doesn't have, so the preview never requests them from the app", () => {
    const html = buildPreviewHtml({
      "index.html":
        '<head><link rel="stylesheet" href="css/styles.css"><script src="/api/chat"></script></head><body><script src="js/app.js" defer></script></body>',
    })!;
    expect(html).not.toMatch(/href="css\/styles\.css"|src="\/api\/chat"|src="js\/app\.js"/);
    expect(html).toContain("<!-- css/styles.css not in this site yet -->");
    expect(html).toContain("<!-- api/chat not in this site yet -->");
    expect(html).toContain("<!-- js/app.js not in this site yet -->");
  });

  it("can't close the placeholder comment early with a hostile path", () => {
    const html = buildPreviewHtml({ "index.html": '<script src="x--><img src=x onerror=alert(1)>.js"></script>' })!;
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelectorAll("img")).toHaveLength(0);
  });

  it("escapes </script> and </style> inside inlined files so they can't break out", () => {
    const html = buildPreviewHtml({
      "index.html": '<head><link rel="stylesheet" href="a.css"></head><body><script src="a.js"></script></body>',
      "a.css": "/* </style><script>alert(1)</script> */",
      "a.js": 'const s = "</script><img src=x onerror=alert(1)>";',
    })!;
    expect(html).toContain("<\\/style>");
    expect(html).toContain('"<\\/script><img src=x onerror=alert(1)>"');
    // The only real closing tags are ours: one per inlined file plus the injected guard scripts.
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.querySelectorAll("img")).toHaveLength(0);
  });

  it("injects the storage shim and navigation guard before the site's own scripts", () => {
    const html = buildPreviewHtml(files)!;
    const guard = html.indexOf(PREVIEW_NAVIGATE);
    expect(html.indexOf("localStorage")).toBeLessThan(html.indexOf("<style"));
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(html.indexOf('data-file="js/app.js"'));
  });

  it("renders the requested page, falling back to index.html for an unknown one", () => {
    const multi = { "index.html": "<body>Home</body>", "about.html": "<body>About</body>" };
    expect(buildPreviewHtml(multi, "about.html")).toContain("About");
    expect(buildPreviewHtml(multi, "nope.html")).toContain("Home");
  });

  it("JSON-escapes the page, page list and hash so they can't close the guard's <script>", () => {
    const html = buildPreviewHtml({ "index.html": "<head></head>" }, undefined, "#</script><script>alert(1)</script>")!;
    const guardSrc = html.match(/<script>\(function\(\)\{\nvar PAGE=[\s\S]*?<\/script>/)![0];
    expect(guardSrc).toContain("\\u003c/script>");
    expect(guardSrc.slice(0, -"</script>".length)).not.toContain("</script");
  });
});
