import { z } from "zod";

/*
 * The study space (the dashboard): its covers, pastels and limits. Shared
 * by the server and the client, so no server-only imports.
 */

/** Built-in cover pictures, in public/covers (the first six made by scripts/make-covers.py). */
export const COVERS = [
  { name: "dusk", label: "Dusk rooftops" },
  { name: "night", label: "City at night" },
  { name: "forest", label: "Misty forest" },
  { name: "lavender", label: "Lavender hills" },
  { name: "rain", label: "Rainy street" },
  { name: "ocean", label: "Ocean dawn" },
  // Animated pixel art (public/covers, from looping GIFs).
  { name: "overgrown", label: "Overgrown city" },
  { name: "window", label: "Rain on the window" },
  { name: "neon", label: "Neon alley" },
  { name: "campfire", label: "Campfire" },
  { name: "shop", label: "Corner shop" },
  { name: "lake", label: "Lake cabin" },
  { name: "stream", label: "Forest stream" },
  { name: "castle", label: "Autumn castle" },
] as const;
export type CoverName = (typeof COVERS)[number]["name"];

export const isBuiltInCover = (c: string): c is CoverName => COVERS.some((x) => x.name === c);

/** Where a cover's picture is: a built-in one, or their own ("upload", versioned so a new one shows). */
export function coverUrl(cover: string, small = false, version?: string | number) {
  if (isBuiltInCover(cover)) return `/covers/${cover}${small ? "-small" : ""}.webp`;
  return `/api/space/cover${version ? `?v=${version}` : ""}`;
}

export const PASTELS = ["lavender", "pink", "rose", "peach", "butter", "sky", "mint"] as const;
export type Pastel = (typeof PASTELS)[number];

/** Background classes for each pastel (written out so Tailwind sees them). */
export const PASTEL_BG: Record<Pastel, string> = {
  lavender: "bg-pastel-lavender",
  pink: "bg-pastel-pink",
  rose: "bg-pastel-rose",
  peach: "bg-pastel-peach",
  butter: "bg-pastel-butter",
  sky: "bg-pastel-sky",
  mint: "bg-pastel-mint",
};
export const pastelBg = (c: string) => PASTEL_BG[(PASTELS as readonly string[]).includes(c) ? (c as Pastel) : "sky"];


export const spaceSchema = z.object({
  cover: z.union([z.enum(COVERS.map((c) => c.name) as [CoverName, ...CoverName[]]), z.literal("upload")]),
  title: z.string().trim().min(1, "Give your space a name.").max(80),
  quote: z.string().trim().max(160),
  icon: z.string().trim().min(1).max(16),
});
export type Space = z.infer<typeof spaceSchema>;

export const DEFAULT_QUOTE = "Good things come to those who work for it.";

export const courseSchema = z.object({
  name: z.string().trim().min(1, "Give the course a name.").max(60),
  icon: z.string().trim().min(1).max(16),
  color: z.enum(PASTELS),
  cover: z.enum(COVERS.map((c) => c.name) as [CoverName, ...CoverName[]]),
});
export type CourseInput = z.infer<typeof courseSchema>;

/** Emoji to pick from for courses and the space. */
export const ICONS = ["📚", "📘", "📗", "📙", "📐", "➗", "🧮", "🧪", "⚗️", "🧬", "🔭", "🌍", "🏛️", "✍️", "🎨", "🎵", "💻", "🧠", "🌱", "⭐", "🌙", "☕", "🐱", "🌸"];
