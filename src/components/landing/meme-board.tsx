import Image, { type StaticImageData } from "next/image";
import { DOT_GRID } from "@/components/landing/site-chrome";
import judgingCat from "./memes/judging-cat.webp";
import nerdCat from "./memes/nerd-cat.webp";
import smellCat from "./memes/smell-cat.webp";

/**
 * A piece of canvas with three cat memes pasted onto it and a handwritten
 * caption under each, for the landing page's "Whiteboards are so 1900s"
 * section. On phones each caption sits beside its picture.
 */

const MEMES: { src: StaticImageData; alt: string; caption: string; says?: string }[] = [
  {
    src: judgingCat,
    alt: "A white cat giving the camera an unimpressed side-eye",
    caption: "When they erase the board before you copy it down",
  },
  {
    src: nerdCat,
    alt: "A cat in thick black glasses with buck teeth, raising one finger",
    caption: "The friend who actually did the reading",
    says: "Um, actually…",
  },
  {
    src: smellCat,
    alt: "A white cat sniffing the camera up close, captioned “U has a smell”",
    caption: "Your prof, grading your homework",
  },
];

export function MemeScene() {
  return (
    <div className="relative overflow-hidden rounded-xl bg-white p-6 ring-1 ring-grey-900/5 sm:p-10" style={DOT_GRID}>
      <div className="grid gap-7 sm:grid-cols-3 sm:items-start sm:gap-6 lg:gap-8">
        {MEMES.map((meme) => (
          <figure
            key={meme.caption}
            data-meme=""
            className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-1 sm:items-start sm:gap-3"
          >
            <Image
              src={meme.src}
              alt={meme.alt}
              sizes="(min-width: 1392px) 230px, (min-width: 640px) 26vw, 136px"
              placeholder="blur"
              className="h-auto w-full rounded-lg shadow-float ring-1 ring-grey-900/10"
            />
            <figcaption className="font-hand text-[24px] leading-[1.1] text-grey-900 sm:text-[26px] lg:text-[28px]">
              {meme.says ? <span className="mb-1 block text-red">{meme.says}</span> : null}
              {meme.caption}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
