"use client";

import { CalendarDays, Info, Link2, X } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { CopyIcon } from "@/components/ui/copy-icon";
import { useCopyText } from "@/hooks/use-copy-text";

export interface ShareEventSummary {
  title: string;
  bannerUrl: string | null;
  /** Date, time and venue of the session shown on the card, already formatted. */
  detailLine: string;
  /** "Từ 300.000 ₫"; null when the event cannot be bought and shows no price. */
  priceLine: string | null;
}

interface ShareEventDialogProps extends ShareEventSummary {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * "Chia sẻ sự kiện": what the receiver will see (cover, name, date, price) and the event link with
 * a copy button. Bottom sheet on phones, centred dialog from 768px, like the booking dialogs.
 */
export function ShareEventDialog({ isOpen, onClose, ...summary }: ShareEventDialogProps) {
  const t = useTranslations("EventDetail.shareDialog");

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      isDismissable
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/55 data-[entering]:animate-overlay-in data-[exiting]:animate-overlay-out md:items-center md:p-xl"
    >
      <Modal className="flex max-h-[90dvh] w-full max-w-reading-max flex-col overflow-hidden rounded-t-md bg-surface shadow-overlay outline-none data-[entering]:animate-sheet-in data-[exiting]:animate-sheet-out md:rounded-md md:data-[entering]:animate-none md:data-[exiting]:animate-none">
        <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
          <div className="flex items-center justify-between gap-md border-b border-border py-xs pr-xs pl-xl">
            <Heading slot="title" className="text-headline-sm text-ink">
              {t("title")}
            </Heading>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm text-ink transition-colors duration-120 ease-out hover:bg-neutral"
            >
              <X aria-hidden size={20} strokeWidth={1.75} />
            </button>
          </div>
          <ShareEventBody {...summary} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** Cover of the card; a plain block with "Ảnh bìa" when the event has none or it fails to load. */
function ShareCover({ bannerUrl }: { bannerUrl: string | null }) {
  const t = useTranslations("EventDetail.shareDialog");
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = bannerUrl !== null && bannerUrl !== "" && failedUrl !== bannerUrl;

  return (
    <div className="relative size-[88px] shrink-0 overflow-hidden rounded-sm bg-border">
      {showImage ? (
        <Image
          src={bannerUrl}
          alt=""
          fill
          sizes="88px"
          unoptimized
          onError={() => setFailedUrl(bannerUrl)}
          className="object-cover"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-label-sm text-ink-subtle">
          {t("cover")}
        </span>
      )}
    </div>
  );
}

/**
 * Body of the dialog. It mounts only while the dialog is open, in the browser, so it reads the page
 * address once on mount. The link is the page without its query string, so a picked session is not
 * forced on others.
 */
function ShareEventBody({ title, bannerUrl, detailLine, priceLine }: ShareEventSummary) {
  const t = useTranslations("EventDetail.shareDialog");
  const { status, copy } = useCopyText();
  const [url] = useState(() => `${window.location.origin}${window.location.pathname}`);
  const isCopied = status === "copied";
  const linkId = useId();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-col gap-xl p-xl">
        <div className="flex gap-md rounded-md border border-border bg-neutral p-md">
          <ShareCover bannerUrl={bannerUrl} />
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-xs">
            <p className="line-clamp-2 text-label-lg break-words text-ink">{title}</p>
            <p className="flex items-start gap-xs text-body-sm text-ink-muted">
              <CalendarDays aria-hidden size={16} strokeWidth={1.75} className="mt-[3px] shrink-0" />
              <span className="min-w-0 break-words">{detailLine}</span>
            </p>
            {priceLine && <p className="text-label-md text-ink">{priceLine}</p>}
          </div>
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={linkId} className="text-label-md text-ink">
            {t("linkLabel")}
          </label>
          <div className="flex items-center gap-sm">
            <div className="relative min-w-0 flex-1">
              <Link2
                aria-hidden
                size={18}
                strokeWidth={1.75}
                className="pointer-events-none absolute top-1/2 left-md -translate-y-1/2 text-ink-subtle"
              />
              {/* body-md keeps iOS from zooming in when the field is focused. */}
              <input
                id={linkId}
                readOnly
                value={url}
                onFocus={(event) => event.currentTarget.select()}
                className="h-3xl w-full truncate rounded-sm border border-border-strong bg-surface pr-md pl-[44px] text-body-md text-ink outline-none focus:border-info focus:ring-1 focus:ring-info"
              />
            </div>
            <Button onClick={() => void copy(url)} className="shrink-0">
              <CopyIcon isCopied={isCopied} />
              {t("copy")}
            </Button>
          </div>
          {/* The tick confirms a copy; only a failure needs words. */}
          <p role="status" className={status === "failed" ? "text-body-sm text-danger" : "sr-only"}>
            {isCopied && t("copied")}
            {status === "failed" && t("copyFailed")}
          </p>
        </div>
      </div>

      <p className="mt-auto flex items-center gap-sm border-t border-border bg-neutral px-xl py-md pb-[calc(var(--spacing-md)+env(safe-area-inset-bottom))] text-body-sm text-ink-muted md:pb-md">
        <Info aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
        {t("notice")}
      </p>
    </div>
  );
}
