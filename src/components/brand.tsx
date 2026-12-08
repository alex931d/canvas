import { cn } from "@/lib/utils";

/**
 * The site's icon, the same drawing as src/app/icon.svg: a teal cat with a
 * hand-drawn s. Sized by the text around it (1em) unless given a size.
 */
export function BrandIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-[1em] shrink-0", className)}>
      <path
        fill="#277c78"
        d="M9 25 7.5 6.5Q7.4 4 9.6 5.2L25 14H39L54.4 5.2Q56.6 4 56.5 6.5L55 25V50Q55 60 45 60H19Q9 60 9 50Z"
      />
      <path fill="#f2cdac" d="M12.5 20 11.7 10.8 20 15.6Z M51.5 20 52.3 10.8 44 15.6Z" />
      <path
        transform="rotate(-8 32 38)"
        fill="none"
        stroke="#fff"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M41.5 27.5C38 22.5 23.5 22 23.5 30.5 23.5 38.5 41 35 41 44.5 41 53 25.5 54 21 47.5"
      />
    </svg>
  );
}

/** The icon and "Studiables" in the serif, for inside a link or heading. The ".com" is quieter, and optional. */
export function BrandName({
  className,
  iconClassName,
  shortOnPhones = false,
  withCom = false,
}: {
  className?: string;
  iconClassName?: string;
  /** Leave out the ".com" on narrow screens, where the header is tight. */
  shortOnPhones?: boolean;
  /** Show the ".com". */
  withCom?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-[0.35em] font-serif leading-none font-[450] tracking-[-0.01em]", className)}>
      <BrandIcon className={cn("size-[1em]", iconClassName)} />
      <span>
        Studiables
        {withCom ? <span className={cn("opacity-55", shortOnPhones && "max-sm:hidden")}>.com</span> : null}
      </span>
    </span>
  );
}
