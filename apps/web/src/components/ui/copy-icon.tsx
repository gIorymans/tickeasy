import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

const LAYER = "col-start-1 row-start-1 transition-[opacity,transform] duration-200 ease-out";

/**
 * Copy icon that turns into a success tick once the text is copied, crossfading and scaling so the
 * change is smooth. Decorative: the button around it carries the label and the result is announced
 * by a status element next to it.
 */
export function CopyIcon({ isCopied, size = 20 }: { isCopied: boolean; size?: number }) {
  return (
    <span aria-hidden className="grid place-items-center">
      <Copy size={size} strokeWidth={1.75} className={cn(LAYER, isCopied ? "scale-50 opacity-0" : "scale-100 opacity-100")} />
      <Check
        size={size}
        strokeWidth={1.75}
        className={cn(LAYER, "text-success", isCopied ? "scale-100 opacity-100" : "scale-50 opacity-0")}
      />
    </span>
  );
}
