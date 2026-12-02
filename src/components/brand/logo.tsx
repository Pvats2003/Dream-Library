import { cn } from "@/lib/cn";

/** App mark: a brass desk lamp over an open book, on library green. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-14 place-items-center rounded-[16px] bg-panel text-panel-fg", className)} aria-hidden>
      <svg viewBox="0 0 24 24" className="size-[66%]" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {/* lamp shade + soft light */}
        <path d="M8.2 2.8h7.6l2.4 4.6H5.8Z" fill="var(--panel-accent)" />
        <path d="M7.2 8.6h9.6l1.6 3.4H5.6Z" fill="var(--panel-accent)" opacity=".22" />
        {/* open book */}
        <path d="M12 14.6v6.4" stroke="currentColor" strokeWidth={1.8} />
        <path
          d="M3.5 19.6v-5.3c0-.3.2-.5.5-.5 3 0 5.6.3 8 1.8 2.4-1.5 5-1.8 8-1.8.3 0 .5.2.5.5v5.3c0 .3-.2.5-.5.5-3 0-5.6.4-8 1.8-2.4-1.4-5-1.8-8-1.8-.3 0-.5-.2-.5-.5Z"
          stroke="currentColor"
          strokeWidth={1.8}
        />
      </svg>
    </span>
  );
}
