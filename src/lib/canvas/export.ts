import { elementBounds, padRect, unionRects, type Rect } from "./geometry";
import {
  buildPdf,
  pageFor,
  type Paper,
  type PdfImage,
  type PdfPage,
} from "./pdf";
import { exportRegion, renderRegion, type RenderEnv } from "./render";
import type { CanvasElement, FrameElement } from "./schema";

/*
 * Exporting a drawing to hand in: the whole board, a selection (a mind map,
 * say), one frame, or every frame as the pages of a PDF, as PNG, JPEG or PDF.
 */

export type ExportWhat =
  | { kind: "board" }
  | { kind: "selection" }
  | { kind: "frame"; id: string }
  | { kind: "frames" };
export type ExportFormat = "png" | "jpeg" | "pdf";
/** "board" keeps the drawing's own background. Transparent works for PNG only. */
export type ExportBackground = "board" | "white" | "transparent";

/** One picture to make: the part of the world it shows, and what's drawn in it. */
export type ExportPage = {
  title: string;
  region: Rect;
  scene: readonly CanvasElement[];
};

const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h;

export const framesInOrder = (elements: readonly CanvasElement[]) =>
  elements
    .filter((e): e is FrameElement => e.type === "frame")
    .sort((a, b) => a.order - b.order);

/** The pictures an export makes. Empty when there's nothing to show (no selection, no frames). */
export function exportPages(
  elements: readonly CanvasElement[],
  what: ExportWhat,
  selected: readonly string[],
): ExportPage[] {
  const frameRect = (f: FrameElement): Rect => ({
    x: f.x,
    y: f.y,
    w: f.w,
    h: f.h,
  });
  switch (what.kind) {
    case "board":
      return elements.length
        ? [
            {
              title: "Board",
              region: exportRegion(elements, 48),
              scene: elements,
            },
          ]
        : [];
    case "frames":
      return framesInOrder(elements).map((f) => ({
        title: f.title,
        region: frameRect(f),
        scene: elements,
      }));
    case "frame": {
      const f = framesInOrder(elements).find((x) => x.id === what.id);
      return f
        ? [{ title: f.title, region: frameRect(f), scene: elements }]
        : [];
    }
    case "selection": {
      const set = new Set(selected);
      const chosen = elements.filter((e) => set.has(e.id));
      // Frames don't draw in exports: a selected frame stands for what's in it.
      const frames = chosen.filter(
        (e): e is FrameElement => e.type === "frame",
      );
      if (chosen.length === 1 && frames.length === 1)
        return exportPages(elements, { kind: "frame", id: frames[0].id }, []);
      const inside = elements.filter(
        (e) =>
          !set.has(e.id) &&
          frames.some((f) => contains(frameRect(f), elementBounds(e))),
      );
      const scene = [...chosen, ...inside].filter((e) => e.type !== "frame");
      const box = unionRects([
        ...scene.map(elementBounds),
        ...frames.map(frameRect),
      ]);
      if (!box) return [];
      const order = new Map(elements.map((e, i) => [e.id, i]));
      return [
        {
          title: "Selection",
          region: padRect(box, 24),
          scene: scene.sort((a, b) => order.get(a.id)! - order.get(b.id)!),
        },
      ];
    }
  }
}

/** Pixels per world unit for a picture: sharp (2×) but never past `most` pixels on its long side. */
export const exportScale = (region: Rect, most = 6000, sharp = 2) =>
  Math.min(sharp, most / Math.max(region.w, region.h, 1));

function render(
  page: ExportPage,
  background: string,
  bg: ExportBackground,
  env: RenderEnv,
  scale: number,
) {
  const fill =
    bg === "white"
      ? "#ffffff"
      : bg === "transparent"
        ? "transparent"
        : background;
  return renderRegion({
    elements: page.scene,
    background: fill,
    region: page.region,
    scale,
    env,
  });
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b ? resolve(b) : reject(new Error("The picture was too big to make.")),
      type,
      quality,
    ),
  );

/** A page's pixels for a PDF: RGB, deflated, or JPEG where the browser can't deflate. */
async function pdfImage(canvas: HTMLCanvasElement): Promise<PdfImage> {
  const { width, height } = canvas;
  if (typeof CompressionStream === "undefined") {
    const jpeg = await toBlob(canvas, "image/jpeg", 0.92);
    return {
      kind: "jpeg",
      width,
      height,
      bytes: new Uint8Array(await jpeg.arrayBuffer()),
    };
  }
  const rgba = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    // Anything see-through lands on white paper.
    const a = rgba[i + 3] / 255;
    rgb[j] = Math.round(rgba[i] * a + 255 * (1 - a));
    rgb[j + 1] = Math.round(rgba[i + 1] * a + 255 * (1 - a));
    rgb[j + 2] = Math.round(rgba[i + 2] * a + 255 * (1 - a));
  }
  const stream = new Blob([rgb])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  return {
    kind: "flate",
    width,
    height,
    bytes: new Uint8Array(await new Response(stream).arrayBuffer()),
  };
}

/** Make the file. */
export async function exportFile(opts: {
  pages: readonly ExportPage[];
  format: ExportFormat;
  background: string;
  bg: ExportBackground;
  paper: Paper;
  env: RenderEnv;
  title: string;
}): Promise<Blob> {
  const { pages, format, background, bg, paper, env, title } = opts;
  if (!pages.length) throw new Error("There's nothing to export.");
  if (format !== "pdf") {
    const page = pages[0];
    // JPEG has no see-through: transparent becomes the board's background.
    const canvas = render(
      page,
      background,
      format === "jpeg" && bg === "transparent" ? "board" : bg,
      env,
      exportScale(page.region),
    );
    return toBlob(canvas, format === "png" ? "image/png" : "image/jpeg", 0.92);
  }
  const out: PdfPage[] = [];
  for (const page of pages) {
    const size = pageFor(paper, page.region.w, page.region.h);
    // About 200 dots per inch of paper, and no more than 4,000 pixels.
    const inches = Math.max(size.width, size.height) / 72;
    const scale = Math.min(
      exportScale(page.region, 4000, 4),
      (inches * 200) / Math.max(page.region.w, page.region.h, 1),
    );
    const canvas = render(
      page,
      background,
      bg === "transparent" ? "white" : bg,
      env,
      scale,
    );
    out.push({ ...size, image: await pdfImage(canvas) });
  }
  return new Blob([buildPdf(out, { title })], { type: "application/pdf" });
}
