import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** `workspace` is the 1360px width of organization pages with tables (ORGANIZATION_DESIGN.md Layout). */
  width?: "content" | "workspace";
}

/** Page gutter (16px mobile, 40px desktop) with the 1200px content width from DESIGN.md. */
export function Container({ width = "content", className, children, ...props }: ContainerProps) {
  return (
    <div className="px-margin-mobile md:px-margin-desktop" {...props}>
      <div className={cn("mx-auto w-full", width === "workspace" ? "max-w-workspace-max" : "max-w-content-max", className)}>
        {children}
      </div>
    </div>
  );
}
