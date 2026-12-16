/*
 * A small PDF writer for exports: one picture per page, centred with a
 * margin. Pictures go in as JPEG (DCTDecode) or as raw RGB pixels squeezed
 * with zlib (FlateDecode), which keeps ink and lettering sharp. Nothing else
 * of PDF is needed, so there's no library.
 */

export type PdfImage =
  | { kind: "jpeg"; width: number; height: number; bytes: Uint8Array }
  /** RGB pixels, three bytes each, row by row, zlib-compressed. */
  | { kind: "flate"; width: number; height: number; bytes: Uint8Array };

export type PdfPage = {
  /** Page size in points (1/72 inch). */
  width: number;
  height: number;
  image: PdfImage;
  /** Gap kept clear round the picture, in points. */
  margin?: number;
};

/** Paper sizes in points, portrait. */
export const PAPER = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
} as const;
export type Paper = keyof typeof PAPER | "fit";

/**
 * The page for a picture of `w` × `h`: the paper turned to match the
 * picture's shape, or ("fit") a page the picture's own shape, about 10
 * inches on its long side.
 */
export function pageFor(
  paper: Paper,
  w: number,
  h: number,
): { width: number; height: number; margin: number } {
  if (paper === "fit") {
    const k = 720 / Math.max(w, h, 1);
    return {
      width: Math.max(72, w * k + 48),
      height: Math.max(72, h * k + 48),
      margin: 24,
    };
  }
  const p = PAPER[paper];
  return w > h
    ? { width: p.height, height: p.width, margin: 36 }
    : { ...p, margin: 36 };
}

/** Where the picture goes on its page: as big as fits inside the margin, centred. */
export function placeImage(page: PdfPage) {
  const m = page.margin ?? 36;
  const aw = Math.max(1, page.width - m * 2);
  const ah = Math.max(1, page.height - m * 2);
  const k = Math.min(aw / page.image.width, ah / page.image.height);
  const w = page.image.width * k;
  const h = page.image.height * k;
  return { x: (page.width - w) / 2, y: (page.height - h) / 2, w, h };
}

const n = (x: number) => (Math.round(x * 100) / 100).toString();

/** A string for the document's title: plain ASCII as a literal, anything else as UTF-16 hex. */
function pdfString(s: string) {
  if (/^[\x20-\x7e]*$/.test(s))
    return `(${s.replace(/[\\()]/g, (c) => `\\${c}`)})`;
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++)
    hex += s.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  return `<${hex}>`;
}

/** The whole PDF file's bytes. */
export function buildPdf(
  pages: readonly PdfPage[],
  opts: { title?: string } = {},
): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const put = (x: string | Uint8Array) => {
    const b = typeof x === "string" ? enc.encode(x) : x;
    chunks.push(b);
    size += b.length;
  };
  const offsets: number[] = [];
  const object = (id: number, body: () => void) => {
    offsets[id] = size;
    put(`${id} 0 obj\n`);
    body();
    put("\nendobj\n");
  };

  // Objects: 1 catalog, 2 page tree, 3 info, then three per page
  // (page, its drawing instructions, its picture).
  const pageId = (i: number) => 4 + i * 3;
  put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  object(1, () => put("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () =>
    put(
      `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`,
    ),
  );
  object(3, () =>
    put(
      `<< /Title ${pdfString(opts.title ?? "Drawing")} /Producer (Canvas) >>`,
    ),
  );
  pages.forEach((page, i) => {
    const id = pageId(i);
    const at = placeImage(page);
    const draw = enc.encode(
      `q ${n(at.w)} 0 0 ${n(at.h)} ${n(at.x)} ${n(at.y)} cm /Im0 Do Q\n`,
    );
    object(id, () =>
      put(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(page.width)} ${n(page.height)}] ` +
          `/Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
      ),
    );
    object(id + 1, () => {
      put(`<< /Length ${draw.length} >>\nstream\n`);
      put(draw);
      put("\nendstream");
    });
    const img = page.image;
    object(id + 2, () => {
      put(
        `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB ` +
          `/BitsPerComponent 8 /Filter /${img.kind === "jpeg" ? "DCTDecode" : "FlateDecode"} /Length ${img.bytes.length} >>\nstream\n`,
      );
      put(img.bytes);
      put("\nendstream");
    });
  });
  const count = pageId(pages.length);
  const xref = size;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++)
    put(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  put(
    `trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );

  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
