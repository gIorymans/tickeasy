import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { buttonVariants, type ButtonVariantProps } from "./button-variants";

export type ButtonLinkProps = ComponentProps<typeof Link> & ButtonVariantProps;

/** Navigation link styled as a DESIGN.md button; keeps `<a>` semantics. */
export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
