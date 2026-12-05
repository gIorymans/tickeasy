"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FileText, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { DOCUMENT_ZOOM_STEPS } from "@/config/admin-ui";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { cn } from "@/lib/cn";
import { isApiError } from "@/lib/api/api-error";
import { openRecordDocuments } from "@/services/admin-audit-service";
import type { DocumentPage, DocumentRecordType } from "@/types/admin";
import { ADMIN_ICON_CONTROL_CLASS, adminButtonVariants } from "./admin-button-variants";
import { useDocumentLabel } from "./admin-document-label";
import { AdminNotice } from "./admin-notice";
import { useAdminErrorMessage } from "./use-admin-error-message";

/**
 * `document-viewer` for identity cards and registration certificates. Nothing is loaded until the
 * admin presses "Xem giấy tờ" (no thumbnails); each opening is recorded in the audit log by the
 * gateway, which the frame says up front. Pages can be zoomed, turned by 90° and viewed one side
 * at a time.
 * @param recordType kind of record, as Identity names it
 * @param recordId record whose documents are opened (the audit log is refreshed afterwards)
 */
export function AdminDocumentViewer({
  recordType,
  recordId,
}: {
  recordType: DocumentRecordType;
  recordId: string;
}) {
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminUi.documents");
  const queryClient = useQueryClient();
  const open = useMutation({
    mutationFn: () => openRecordDocuments(recordType, recordId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(recordId) }),
  });
  const { reset } = open;

  // Document URLs are short-lived: a page shown again later must ask (and be logged) again.
  useEffect(() => () => reset(), [reset]);

  return (
    <section className="flex flex-col gap-admin-md rounded-admin-md bg-admin-surface-sunken p-admin-lg">
      <p className="text-admin-body-sm text-admin-ink-muted">{t("auditNotice")}</p>
      {open.data ? (
        <DocumentPages pages={open.data} onReopen={() => open.mutate()} isReopening={open.isPending} />
      ) : (
        <div className="flex flex-col items-start gap-admin-md">
          {open.isError && <AdminNotice tone="danger" message={
            openErrorKey(open.error) === "openFailed" ? describeError(open.error, t("openFailed")) : t(openErrorKey(open.error))
          } />}
          <button
            type="button"
            disabled={open.isPending}
            onClick={() => open.mutate()}
            className={adminButtonVariants({ variant: "secondary" })}
          >
            <FileText aria-hidden size={16} strokeWidth={1.75} />
            {open.isPending ? t("opening") : open.isError ? t("retry") : t("open")}
          </button>
        </div>
      )}
    </section>
  );
}

/** Landscape ID card proportions until the real image has loaded. */
const DEFAULT_PAGE_RATIO = 2 / 3;

function DocumentPages({
  pages,
  onReopen,
  isReopening,
}: {
  pages: DocumentPage[];
  onReopen: () => void;
  isReopening: boolean;
}) {
  const t = useTranslations("AdminUi.documents");
  const documentLabel = useDocumentLabel();
  const [pageId, setPageId] = useState(pages[0]?.id ?? "");
  const [zoomIndex, setZoomIndex] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [failedId, setFailedId] = useState<string | null>(null);
  // Height / width of the current page, read when it loads.
  const [ratio, setRatio] = useState(DEFAULT_PAGE_RATIO);
  const page = pages.find((item) => item.id === pageId) ?? pages[0];
  const zoom = DOCUMENT_ZOOM_STEPS[zoomIndex];
  const isTurned = rotation % 180 !== 0;
  const iconButton = cn(
    "inline-flex items-center justify-center rounded-admin-sm border border-admin-border-strong bg-admin-surface text-admin-ink hover:bg-admin-row-hover disabled:cursor-not-allowed disabled:text-admin-ink-subtle",
    ADMIN_ICON_CONTROL_CLASS,
  );

  if (!page) return <p className="text-admin-body-md text-admin-ink-muted">{t("none")}</p>;

  const selectPage = (id: string) => {
    setPageId(id);
    setZoomIndex(0);
    setRotation(0);
  };

  return (
    <div className="flex flex-col gap-admin-md">
      <div className="flex flex-wrap items-center justify-between gap-admin-sm">
        <div role="group" aria-label={t("sides")} className="flex flex-wrap gap-admin-xs">
          {pages.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === page.id}
              onClick={() => selectPage(item.id)}
              className={cn(
                adminButtonVariants({ variant: "ghost" }),
                // No hover fill: the chosen tab keeps its own, the others stay plain.
                item.id === page.id ? "bg-admin-table-header hover:bg-admin-table-header" : "hover:bg-transparent",
              )}
            >
              {documentLabel(item.id)}
            </button>
          ))}
        </div>
        <div className={cn("flex items-center gap-admin-xs", page.isPdf && "hidden")}>
          <button
            type="button"
            aria-label={t("zoomOut")}
            disabled={zoomIndex === 0}
            onClick={() => setZoomIndex((index) => Math.max(0, index - 1))}
            className={iconButton}
          >
            <ZoomOut aria-hidden size={16} strokeWidth={1.75} />
          </button>
          <span aria-live="polite" className="min-w-admin-2xl text-center text-admin-number-md text-admin-ink-muted">
            {`${zoom}%`}
          </span>
          <button
            type="button"
            aria-label={t("zoomIn")}
            disabled={zoomIndex === DOCUMENT_ZOOM_STEPS.length - 1}
            onClick={() => setZoomIndex((index) => Math.min(DOCUMENT_ZOOM_STEPS.length - 1, index + 1))}
            className={iconButton}
          >
            <ZoomIn aria-hidden size={16} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label={t("rotate")}
            onClick={() => setRotation((value) => (value + 90) % 360)}
            className={iconButton}
          >
            <RotateCw aria-hidden size={16} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {page.isPdf ? (
        <div className="flex flex-col items-start gap-admin-md rounded-admin-sm border border-admin-border bg-admin-surface p-admin-lg">
          <p className="text-admin-body-md text-admin-ink-muted">{t("pdfNotice")}</p>
          <a
            href={page.url}
            target="_blank"
            rel="noopener noreferrer"
            className={adminButtonVariants({ variant: "secondary" })}
          >
            <ExternalLink aria-hidden size={16} strokeWidth={1.75} />
            {t("openPdf")}
          </a>
        </div>
      ) : failedId === page.id ? (
        <AdminNotice
          tone="danger"
          message={t("imageFailed")}
          action={
            <button
              type="button"
              disabled={isReopening}
              onClick={() => {
                setFailedId(null);
                onReopen();
              }}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {isReopening ? t("opening") : t("reopen")}
            </button>
          }
        />
      ) : (
        // A frame with its own scroll, so zooming never widens the page. The wrapper takes the
        // footprint of the turned page, so a page turned by 90° can still be scrolled to every edge.
        <div className="flex h-[60dvh] max-h-[640px] min-h-[320px] overflow-auto rounded-admin-sm border border-admin-border bg-admin-surface p-admin-sm">
          <div
            className="relative m-auto shrink-0"
            style={{
              width: `${zoom * (isTurned ? ratio : 1)}%`,
              aspectRatio: isTurned ? `${ratio}` : `${1 / ratio}`,
            }}
          >
            <Image
              src={page.url}
              alt={documentLabel(page.id)}
              width={1200}
              height={800}
              unoptimized
              onLoad={(event) => {
                const image = event.currentTarget;
                if (image.naturalWidth > 0) setRatio(image.naturalHeight / image.naturalWidth);
              }}
              onError={() => setFailedId(page.id)}
              style={{
                width: `${isTurned ? 100 / ratio : 100}%`,
                maxWidth: "none",
                height: "auto",
                transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
              }}
              className="absolute top-1/2 left-1/2 transition-transform duration-100 ease-out"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** Message key for a failed opening: a missing record or document is not a network problem. */
function openErrorKey(error: unknown): "openFailed" | "notFound" | "noDocuments" {
  if (isApiError(error) && error.code === "ADMIN_DOCUMENT_RECORD_NOT_FOUND") return "notFound";
  if (isApiError(error) && error.code === "ADMIN_DOCUMENT_NOT_AVAILABLE") return "noDocuments";
  return "openFailed";
}
