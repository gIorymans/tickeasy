"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useController, useFormContext } from "react-hook-form";
import { FileDropZone } from "@/components/organization/ui/file-drop-zone";
import { LOGO_MIN_SIZE } from "@/config/profile";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { loadDocumentPreview, peekDocumentPreview, saveDocumentPreview } from "@/lib/organizer/document-previews";
import { uploadApplicationDocument } from "@/services/organizer-application-service";
import { useApplicationField } from "./application-form-context";

type DocumentFieldKey = "idCardFront" | "idCardBack" | "householdLicense" | "businessLicense" | "logo";

const MEGABYTE = 1024 * 1024;
const DOCUMENT_TYPES: Record<DocumentFieldKey, "ID_CARD_FRONT" | "ID_CARD_BACK" | "BUSINESS_LICENSE" | "LOGO"> = {
  idCardFront: "ID_CARD_FRONT",
  idCardBack: "ID_CARD_BACK",
  householdLicense: "BUSINESS_LICENSE",
  businessLicense: "BUSINESS_LICENSE",
  logo: "LOGO",
};

/** Photos of an ID card; scans of a certificate may also be a PDF. */
export const DOCUMENT_RULES = {
  photo: { types: ["image/jpeg", "image/png"], formats: "JPG, PNG", maxBytes: 5 * MEGABYTE },
  certificate: {
    types: ["application/pdf", "image/jpeg", "image/png"],
    formats: "PDF, JPG, PNG",
    maxBytes: 10 * MEGABYTE,
  },
  logo: { types: ["image/jpeg", "image/png"], formats: "JPG, PNG", maxBytes: 2 * MEGABYTE },
} as const;

interface DocumentFieldProps {
  field: DocumentFieldKey;
  label: string;
  rule: keyof typeof DOCUMENT_RULES;
  recommendation?: string;
  isOptional?: boolean;
}

/**
 * Upload of one legal document or the logo. The file is uploaded as soon as it is chosen and the
 * form keeps only the returned key, so the draft can be saved and reopened later.
 */
export function DocumentField({ field, label, rule, recommendation, isOptional = false }: DocumentFieldProps) {
  const t = useTranslations("OrganizerRegistration");
  const { control, setValue } = useFormContext<ApplicationFormValues>();
  const { field: controller } = useController({ control, name: field });
  const { anchorId, error, isLocked, notice, scheduleSave } = useApplicationField(field);
  const [localFile, setLocalFile] = useState<File | null>(null);
  // The callbacks live on the mutation, not on `mutate`: the buyer may press "Tiếp tục" while the
  // file is still uploading, and callbacks given to `mutate` are dropped once this field unmounts,
  // which lost the document.
  const upload = useMutation({
    mutationFn: ({ file }: { file: File }) => uploadApplicationDocument(file, DOCUMENT_TYPES[field]),
    onSuccess: (ref, { file }) => {
      saveDocumentPreview(ref.key, file);
      setValue(field, ref, { shouldDirty: true, shouldTouch: true });
      scheduleSave();
    },
  });
  const apiMessage = useApiErrorMessage();
  const { types, formats, maxBytes } = DOCUMENT_RULES[rule];
  const stored = controller.value;
  const storedKey = stored?.key ?? null;
  // After a reload the chosen file is read back from IndexedDB; `peek` covers moving between steps.
  const [restored, setRestored] = useState<{ key: string; file: File } | null>(null);

  useEffect(() => {
    if (!storedKey || peekDocumentPreview(storedKey)) return;
    let isCurrent = true;
    void loadDocumentPreview(storedKey).then((file) => {
      if (isCurrent && file) setRestored({ key: storedKey, file });
    });
    return () => {
      isCurrent = false;
    };
  }, [storedKey]);

  const handleFile = (file: File) => {
    setLocalFile(file);
    upload.mutate({ file });
  };
  // The chosen image, so its thumbnail survives moving to another step and back.
  const keptFile = storedKey
    ? (peekDocumentPreview(storedKey) ?? (restored?.key === storedKey ? restored.file : null))
    : null;
  const shownFile = upload.isPending ? localFile : keptFile;

  return (
    <div id={anchorId} className="flex flex-col gap-xs">
      <FileDropZone
        label={isOptional ? `${label} ${t("optional")}` : label}
        acceptedTypes={types}
        formatsLabel={formats}
        maxBytes={maxBytes}
        recommendation={recommendation}
        file={shownFile}
        existingFile={stored ? { name: stored.fileName, thumbnailUrl: null } : null}
        onFileChange={handleFile}
        errorMessage={upload.isError ? (apiMessage(upload.error) ?? t("upload.failed")) : error}
        isDisabled={isLocked || upload.isPending}
        notice={notice}
        thumbnailShape={field === "logo" ? "square" : "wide"}
        minImageSize={field === "logo" ? LOGO_MIN_SIZE : undefined}
      />
      {upload.isPending && (
        <p role="status" className="text-body-sm text-ink-subtle">
          {t("upload.uploading")}
        </p>
      )}
    </div>
  );
}
