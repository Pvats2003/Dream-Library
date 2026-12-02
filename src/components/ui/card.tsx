import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-[18px] border border-border/70 bg-surface shadow-sm", className)} {...props} />;
}
