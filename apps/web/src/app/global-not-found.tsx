import Link from "next/link";
import { buttonVariants } from "@/components/ui/button-variants";
import messages from "@/messages/vi.json";
import "@/styles/globals.css";
import { fontVariables } from "./fonts";

/**
 * 404 for URLs that match no route at all. The root layout lives under `[locale]`,
 * so this page renders its own document and global styles.
 */
export default function GlobalNotFound() {
  return (
    <html lang="vi" className={fontVariables}>
      <body>
        <main className="px-margin-mobile py-3xl md:px-margin-desktop">
          <div className="mx-auto flex max-w-content-max flex-col gap-lg">
            <h1 className="text-headline-lg text-ink">{messages.Errors.notFoundTitle}</h1>
            <p className="text-body-md text-ink-muted">{messages.Errors.notFoundBody}</p>
            <div>
              <Link
                href="/"
                className={buttonVariants({ variant: "primary" })}
              >
                {messages.Errors.backHome}
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
