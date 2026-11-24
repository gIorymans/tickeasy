"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the browser print dialog; the print stylesheet reduces the page to the A4 sheet. */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="secondary" size="compact" onClick={() => window.print()}>
      <Printer className="size-5" strokeWidth={1.75} aria-hidden="true" />
      {label}
    </Button>
  );
}
