import { vi } from "vitest";
import { downloadBlob, zipFiles } from "@/lib/zip";

/** Reads a stored (uncompressed) zip back into { path: text }, checking its structure. */
async function unzip(blob: Blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(buf.buffer);
  const eocd = buf.length - 22;
  expect(view.getUint32(eocd, true)).toBe(0x06054b50);
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const out: Record<string, { text: string; crc: number }> = {};
  for (let n = 0; n < count; n++) {
    expect(view.getUint32(p, true)).toBe(0x02014b50);
    const crc = view.getUint32(p + 16, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.slice(p + 46, p + 46 + nameLen));
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const dataStart = local + 30 + view.getUint16(local + 26, true);
    out[name] = { text: new TextDecoder().decode(buf.slice(dataStart, dataStart + size)), crc };
    p += 46 + nameLen;
  }
  return out;
}

describe("zipFiles", () => {
  it("writes every file with its path and contents", async () => {
    const files = { "index.html": "<h1>héllo ✓</h1>", "css/styles.css": "h1{}", "js/app.js": "" };
    const entries = await unzip(zipFiles(files));
    expect(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, v.text]))).toEqual(files);
  });

  it("stores the correct CRC-32", async () => {
    // CRC-32 of "hello" is 0x3610a686.
    expect((await unzip(zipFiles({ a: "hello" }))).a.crc).toBe(0x3610a686);
  });

  it("produces a valid empty archive", async () => {
    expect(await unzip(zipFiles({}))).toEqual({});
  });

  it("is a zip blob", () => {
    expect(zipFiles({ a: "1" }).type).toBe("application/zip");
  });
});

describe("downloadBlob", () => {
  it("clicks a temporary link with the filename, then revokes the URL", () => {
    vi.useFakeTimers();
    const create = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadBlob(new Blob(["x"]), "website.zip");
    expect(create).toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("website.zip");
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith("blob:test");
  });
});
