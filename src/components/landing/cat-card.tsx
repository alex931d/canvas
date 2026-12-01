import Image, { type StaticImageData } from "next/image";
import { cn } from "@/lib/utils";
import judgingCat from "./memes/judging-cat.webp";
import nerdCat from "./memes/nerd-cat.webp";
import smellCat from "./memes/smell-cat.webp";

/**
 * A small cat meme on the landing page: a photo card, a little tilted, with a
 * speech bubble above it. The bubble hangs off to the right, outside the
 * card's own width, so leave room above (about 2rem) and to the right.
 */

const CATS: Record<"judging" | "nerd" | "smell", { src: StaticImageData; alt: string }> = {
  judging: { src: judgingCat, alt: "A white cat giving the camera an unimpressed side-eye" },
  nerd: { src: nerdCat, alt: "A cat in thick black glasses with buck teeth, raising one finger" },
  smell: { src: smellCat, alt: "A white cat sniffing the camera up close, captioned “U has a smell”" },
};

export function CatCard({
  cat,
  says,
  tilt = "-rotate-3",
  className,
}: {
  cat: keyof typeof CATS;
  /** What the cat says, in its speech bubble. */
  says: string;
  /** The card's tilt, as a Tailwind rotate class. */
  tilt?: string;
  className?: string;
}) {
  const { src, alt } = CATS[cat];
  return (
    <figure data-cat={cat} className={cn("relative w-fit pt-8", className)}>
      <span
        className={cn(
          "block w-[112px] rounded-lg bg-white p-1.5 shadow-float ring-1 ring-grey-900/10 transition-transform duration-300 hover:rotate-0 sm:w-[132px]",
          tilt,
        )}
      >
        <Image src={src} alt={alt} sizes="132px" placeholder="blur" className="h-auto w-full rounded-md" />
      </span>
      <figcaption className="absolute top-0 left-[55%] -rotate-2 rounded-xl bg-white px-3 pt-0.5 pb-1.5 font-hand text-[23px] leading-none whitespace-nowrap text-grey-900 shadow-float ring-1 ring-grey-900/10 sm:text-[25px]">
        {says}
        {/* The bubble's tail, pointing down at the cat. */}
        <span
          aria-hidden
          className="absolute -bottom-[6px] left-4 size-3 rotate-45 border-r border-b border-grey-900/10 bg-white"
        />
      </figcaption>
    </figure>
  );
}
