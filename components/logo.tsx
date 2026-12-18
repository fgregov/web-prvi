import { cn } from "@/lib/utils";

/** Wordmark: a road that bends through a dot (a stop along the way). */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "text-primary inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <path
          d="M8 24c0-6 16-4 16-11 0-3-2-5-5-5"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          className="stroke-primary-foreground"
        />
        <circle cx="12" cy="8" r="3" className="fill-action" />
      </svg>
      Usput
    </span>
  );
}
