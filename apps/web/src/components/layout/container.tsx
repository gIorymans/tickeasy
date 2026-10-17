import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Page gutter (16px mobile, 40px desktop) with the 1200px content width from DESIGN.md. */
export function Container({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className="px-margin-mobile md:px-margin-desktop" {...props}>
      <div className={cn("mx-auto w-full max-w-content-max", className)}>{children}</div>
    </div>
  );
}
