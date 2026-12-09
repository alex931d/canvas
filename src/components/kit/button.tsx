import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

/*
 * Buttons are pills with monospace words: filled for the main action (ink
 * on light pages, a pale pill on dark ones), a hairline pill for the rest,
 * plain for toolbars. Sizes are the app's own: 32 and 36 px in the editor's
 * bars, 44 px in headers and forms, 52 px for a page's main action.
 */

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "light" | "link";
export type ButtonSize = "sm" | "md" | "lg" | "xl" | "icon-sm" | "icon-md" | "icon-lg";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/85",
  secondary: "border border-border bg-transparent text-grey-900 hover:border-grey-300 hover:bg-muted aria-expanded:bg-muted",
  ghost: "text-grey-900 hover:bg-muted aria-expanded:bg-muted",
  danger: "bg-red text-white hover:bg-[#b13e2f] dark:hover:bg-red/85",
  /** On a page or a dark surface: the same hairline pill, on the card colour. */
  light: "border border-border bg-card text-grey-900 hover:border-grey-300 hover:bg-muted aria-expanded:bg-muted",
  link: "text-grey-900 underline underline-offset-4 hover:text-green",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 rounded-full px-3.5 text-xs",
  md: "h-9 rounded-full px-4 text-[13px]",
  lg: "h-11 rounded-full px-5.5 text-[13px]",
  xl: "h-[52px] rounded-full px-9 text-sm",
  "icon-sm": "size-8 rounded-full",
  "icon-md": "size-9 rounded-full",
  "icon-lg": "size-10 rounded-full",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  full = false,
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  full?: boolean;
  className?: string;
} = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 font-mono font-medium tracking-[0.01em] whitespace-nowrap outline-none select-none",
    "transition-[background-color,color,box-shadow,translate] active:translate-y-px",
    "focus-visible:ring-[3px] focus-visible:ring-green/45",
    "disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    variant === "link" ? "h-auto rounded-sm p-0" : SIZES[size],
    VARIANTS[variant],
    full && "w-full",
    className,
  );
}

type ButtonProps = React.ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Fill the width of its container. */
  full?: boolean;
  /** Shows a spinner and stops further presses. */
  loading?: boolean;
  /** Style a child element (a link, say) as the button instead. */
  asChild?: boolean;
};

export function Button({
  variant,
  size,
  full,
  loading,
  asChild,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const classes = buttonClasses({ variant, size, full, className });
  if (asChild) {
    return (
      <Slot.Root data-ui="button" className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      data-ui="button"
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}
