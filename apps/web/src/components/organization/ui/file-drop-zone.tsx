"use client";

import Image from "next/image";
import { FileText, Trash2, Upload } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Button, DropZone, FileTrigger, type DropItem, type FileDropItem } from "react-aria-components";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/cn";
import { IconButton } from "./icon-button";

const BYTES_PER_MEGABYTE = 1024 * 1024;

interface FileDropZoneProps {
  label: string;
  /** Accepted MIME types, e.g. `["image/png", "image/jpeg"]`. */
  acceptedTypes: readonly string[];
  /** Human-readable formats shown to the user, e.g. "PNG, JPG". */
  formatsLabel: string;
  maxBytes: number;
  /** Recommended shape or size, e.g. "tỷ lệ 16:9, tối thiểu 1600 x 900". */
  recommendation?: string;
  /** File chosen in this session, kept by the form so a failed submit does not lose it. */
  file: File | null;
  /** Thumbnail of a file uploaded earlier, when there is no new `file`. */
  existingFile?: { name: string; thumbnailUrl: string | null } | null;
  onFileChange: (file: File) => void;
  /** Server-side or form-level error about the file. */
  errorMessage?: string | null;
  isDisabled?: boolean;
  /** Shows the current file only: no picker, no drop target, no upload constraints. */
  isReadOnly?: boolean;
  /** Shown between the label and the zone, e.g. what an admin asked to correct. */
  notice?: ReactNode;
  /** Shape of the image thumbnail: 16:9 for banners and documents, square for logos. */
  thumbnailShape?: "wide" | "square";
  /** Smallest accepted width and height of an image, in pixels, so it stays sharp where shown. */
  minImageSize?: number;
  /** Removes the current file; shown as a trash icon beside "Thay tệp" when given. */
  onRemove?: () => void;
  /** Accessible name of the remove action, e.g. "Gỡ logo". */
  removeLabel?: string;
}

function isFileItem(item: DropItem): item is FileDropItem {
  return item.kind === "file";
}

/**
 * Upload area for banners and legal documents: dashed 1px `border-strong`, accepted formats,
 * size limit and recommended ratio up front. After a file is chosen it shows the file name, a
 * thumbnail for images and "Thay tệp" (ORGANIZATION_DESIGN.md Components, forms).
 */
export function FileDropZone({
  label,
  acceptedTypes,
  formatsLabel,
  maxBytes,
  recommendation,
  file,
  existingFile = null,
  onFileChange,
  errorMessage,
  isDisabled = false,
  isReadOnly = false,
  notice,
  thumbnailShape = "wide",
  minImageSize,
  onRemove,
  removeLabel,
}: FileDropZoneProps) {
  const t = useTranslations("OrgUpload");
  const format = useFormatter();
  const hintId = useId();
  const errorId = useId();
  const [validationError, setValidationError] = useState<string | null>(null);
  const previewUrl = useObjectUrl(file);

  const sizeLabel = format.number(maxBytes / BYTES_PER_MEGABYTE, {
    style: "unit",
    unit: "megabyte",
    maximumFractionDigits: 0,
  });

  const accept = async (candidate: File | undefined) => {
    if (!candidate) return;
    if (!acceptedTypes.includes(candidate.type)) {
      setValidationError(t("errorType", { formats: formatsLabel }));
      return;
    }
    if (candidate.size > maxBytes) {
      setValidationError(t("errorSize", { size: sizeLabel }));
      return;
    }
    if (minImageSize && candidate.type.startsWith("image/")) {
      let size: { width: number; height: number };
      try {
        const bitmap = await createImageBitmap(candidate);
        size = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
      } catch {
        setValidationError(t("errorUnreadable"));
        return;
      }
      if (size.width < minImageSize || size.height < minImageSize) {
        setValidationError(t("errorDimensions", { ...size, min: minImageSize }));
        return;
      }
    }
    setValidationError(null);
    onFileChange(candidate);
  };

  const shownError = validationError ?? errorMessage ?? null;
  const current = file
    ? { name: file.name, thumbnailUrl: file.type.startsWith("image/") ? previewUrl : null }
    : existingFile;

  const chooseButton = (text: string) => isReadOnly ? null : (
    <FileTrigger
      acceptedFileTypes={acceptedTypes}
      onSelect={(files) => void accept(files?.[0])}
    >
      {/* FileTrigger needs a react-aria pressable child to open the file picker. */}
      <Button
        isDisabled={isDisabled}
        aria-describedby={`${hintId}${shownError ? ` ${errorId}` : ""}`}
        className={buttonVariants({ variant: "secondary", size: "compact" })}
      >
        {text}
      </Button>
    </FileTrigger>
  );

  return (
    <div className="flex flex-col gap-sm">
      <p className="text-label-md text-ink">
        {label}
      </p>
      {notice}
      <DropZone
        aria-label={t("dropZone", { label })}
        isDisabled={isDisabled || isReadOnly}
        getDropOperation={(types) =>
          acceptedTypes.some((type) => types.has(type)) ? "copy" : "cancel"
        }
        onDrop={async (event) => {
          const item = event.items.find(isFileItem);
          await accept(item ? await item.getFile() : undefined);
        }}
        className={({ isDropTarget }) =>
          cn(
            "flex flex-col gap-md rounded-sm border p-lg",
            !isReadOnly && "border-dashed",
            isDropTarget ? "border-ink bg-neutral" : "border-border-strong bg-surface",
            shownError && "border-danger",
          )
        }
      >
        {current ? (
          <div className="flex flex-wrap items-center gap-md">
            {current.thumbnailUrl ? (
              <Image
                src={current.thumbnailUrl}
                alt={t("thumbnail", { name: current.name })}
                width={thumbnailShape === "square" ? 64 : 96}
                height={thumbnailShape === "square" ? 64 : 54}
                unoptimized
                className={cn(
                  "rounded-sm bg-neutral object-cover",
                  thumbnailShape === "square" ? "aspect-square w-[64px]" : "aspect-video w-[96px]",
                )}
              />
            ) : (
              <FileText aria-hidden size={20} strokeWidth={1.75} className="text-ink-muted" />
            )}
            <p className="min-w-0 flex-1 text-body-sm break-all text-ink">{current.name}</p>
            {chooseButton(t("replace"))}
            {onRemove && !isReadOnly && (
              <IconButton icon={Trash2} tone="danger" label={removeLabel ?? t("remove")} disabled={isDisabled} onClick={() => { setValidationError(null); onRemove(); }} />
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-md">
            <Upload aria-hidden size={20} strokeWidth={1.75} className="text-ink-muted" />
            <p className="text-body-sm text-ink">{t("dropHint")}</p>
            {chooseButton(t("choose"))}
          </div>
        )}
        {!isReadOnly && (
          <p id={hintId} className="text-body-sm text-ink-subtle">
            {t("constraints", { formats: formatsLabel, size: sizeLabel })}
            {recommendation && ` · ${t("recommendation", { value: recommendation })}`}
          </p>
        )}
      </DropZone>
      {shownError && (
        <p id={errorId} role="alert" className="text-body-sm text-danger">
          {shownError}
        </p>
      )}
    </div>
  );
}

/**
 * Object URL for a local image preview, revoked when the file changes or the zone unmounts. The URL
 * is created in the effect, not in render: Strict Mode runs the cleanup once after mount, which
 * revoked a memoized URL that the image still used, and the thumbnail broke on returning to a step.
 */
function useObjectUrl(file: File | null): string | null {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL must live exactly as long as this effect
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return preview && preview.file === file ? preview.url : null;
}
