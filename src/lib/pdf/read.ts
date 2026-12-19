/**
 * Reading PDFs in the browser for annotation (pdf.js): open a file, then
 * draw each page as a picture to put on the board. Nothing is uploaded
 * until the pages are pictures, which go up like any other image.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

/** The most pages one import takes (each becomes a picture). */
export const MAX_PDF_PAGES = 60;
/** The largest PDF file read. */
export const MAX_PDF_BYTES = 80 * 1024 * 1024;
/** Pages are drawn this many pixels wide at most (sharp when zoomed in a little). */
const PAGE_PIXELS = 1800;

export class PdfError extends Error {}

let lib: Promise<typeof import("pdfjs-dist")> | null = null;
let worker: Worker | null = null;

/** pdf.js, loaded the first time a PDF is opened. */
function pdfjs() {
  lib ??= import("pdfjs-dist").then((m) => {
    worker ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    m.GlobalWorkerOptions.workerPort = worker;
    return m;
  });
  return lib;
}

export const isPdf = (file: { type?: string; name?: string }) => file.type === "application/pdf" || /\.pdf$/i.test(file.name ?? "");

/** Open a PDF file. Fails with a PdfError a person can act on. */
export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  if (file.size > MAX_PDF_BYTES)
    throw new PdfError(`That PDF is over ${MAX_PDF_BYTES / 1024 / 1024} MB. Split it into smaller files first.`);
  const m = await pdfjs();
  try {
    return await m.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "PasswordException") throw new PdfError("That PDF is password-protected. Remove the password, then try again.");
    throw new PdfError("That file couldn't be read as a PDF.");
  }
}

export type PdfPagePicture = {
  blob: Blob;
  /** The page's size in CSS pixels at 100% (72 points = 96 pixels). */
  width: number;
  height: number;
};

/** Page `n` (from 1) as a JPEG on a white background. */
export async function pagePicture(doc: PDFDocumentProxy, n: number): Promise<PdfPagePicture> {
  const page = await doc.getPage(n);
  try {
    const base = page.getViewport({ scale: 1 });
    const width = (base.width * 96) / 72;
    const height = (base.height * 96) / 72;
    const scale = Math.min(3, PAGE_PIXELS / base.width);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new PdfError(`Page ${n} couldn't be drawn.`);
    return { blob, width, height };
  } finally {
    page.cleanup();
  }
}

/** The PDF's title, or the file's name without ".pdf". */
export async function pdfTitle(doc: PDFDocumentProxy, fileName: string): Promise<string> {
  const meta = await doc.getMetadata().catch(() => null);
  const t = (meta?.info as { Title?: unknown } | undefined)?.Title;
  const fromFile = fileName.replace(/\.pdf$/i, "").trim();
  return (typeof t === "string" && t.trim() ? t.trim() : fromFile || "PDF").slice(0, 80);
}
