import { cn } from "@/lib/cn";

const HORIZONTAL_LINE =
  "bg-[repeating-linear-gradient(to_right,var(--color-border-strong)_0_6px,transparent_6px_10px)]";
const VERTICAL_LINE =
  "md:bg-[repeating-linear-gradient(to_bottom,var(--color-border-strong)_0_6px,transparent_6px_10px)]";

interface StubPerforationProps {
  /**
   * `responsive`: horizontal on phones and vertical from the `md` breakpoint, for a ticket whose
   * stub moves to the right on desktop (DESIGN.md Shapes, Cuống vé).
   */
  orientation?: "horizontal" | "responsive";
}

/**
 * `stub-perforation`: 2px dashed line (6px dash, 4px gap) in `border-strong` between the body and
 * the stub, with a half-circle notch of radius `notch` cut at each end in the colour behind the
 * stub. Only used on tickets and the order summary (DESIGN.md Shapes), on the neutral page
 * background so the notches read as cut-outs.
 */
export function StubPerforation({ orientation = "horizontal" }: StubPerforationProps) {
  const isResponsive = orientation === "responsive";
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex h-[20px] shrink-0 items-center",
        isResponsive && "md:h-auto md:w-[20px] md:flex-col md:items-center",
      )}
    >
      <span
        className={cn(
          "absolute -left-[10px] size-[20px] rounded-notch bg-neutral",
          isResponsive && "md:-top-[10px] md:left-0",
        )}
      />
      <span
        className={cn(
          "mx-[10px] h-[2px] flex-1",
          HORIZONTAL_LINE,
          isResponsive && cn("md:mx-0 md:my-[10px] md:h-auto md:w-[2px]", VERTICAL_LINE),
        )}
      />
      <span
        className={cn(
          "absolute -right-[10px] size-[20px] rounded-notch bg-neutral",
          isResponsive && "md:right-auto md:-bottom-[10px] md:left-0",
        )}
      />
    </div>
  );
}
