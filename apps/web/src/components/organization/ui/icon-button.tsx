import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Square 44px action whose meaning is carried by a familiar icon (move, delete, duplicate). The label is
 * required: it is the accessible name and the hover title, since the icon alone has no text.
 */
export function IconButton({ icon: Icon, label, tone = "default", className, type = "button", ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  icon: LucideIcon; label: string; tone?: "default" | "danger";
}) {
  return <button type={type} aria-label={label} title={label} className={cn("inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm text-ink-muted hover:bg-neutral hover:text-ink disabled:cursor-not-allowed disabled:text-border-strong disabled:hover:bg-transparent", tone === "danger" && "hover:text-danger", className)} {...props}>
    <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
  </button>;
}
