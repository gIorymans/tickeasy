"use client";

import { useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

interface RefreshButtonProps {
  children: ReactNode;
  pendingLabel: ReactNode;
}

/** Re-renders the current page on the server, for retrying a failed server-rendered section. */
export function RefreshButton({ children, pendingLabel }: RefreshButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="secondary"
      disabled={isPending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {isPending ? pendingLabel : children}
    </Button>
  );
}
