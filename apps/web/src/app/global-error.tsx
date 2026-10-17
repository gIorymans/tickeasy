"use client";

import { useEffect } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import messages from "@/messages/vi.json";
import "@/styles/globals.css";
import { fontVariables } from "./fonts";

/**
 * Last-resort boundary when the locale layout itself fails. It renders outside
 * next-intl, so it uses the default (Vietnamese) messages.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="vi" className={fontVariables}>
      <body>
        <title>{messages.Errors.systemTitle}</title>
        <main className="px-margin-mobile py-3xl md:px-margin-desktop">
          <div className="mx-auto flex max-w-content-max flex-col gap-lg">
            <h1 className="text-headline-lg text-ink">{messages.Errors.systemTitle}</h1>
            <p className="text-body-md text-ink-muted">{messages.Errors.systemBody}</p>
            <div>
              <button
                type="button"
                onClick={() => retry()}
                className={buttonVariants({ variant: "primary" })}
              >
                {messages.Errors.retry}
              </button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
