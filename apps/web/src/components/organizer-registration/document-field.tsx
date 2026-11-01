"use client";

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useController, useFormContext } from "react-hook-form";
import { FileDropZone } from "@/components/organization/ui/file-drop-zone";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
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
  const { control } = useFormContext<ApplicationFormValues>();
  const { field: controller } = useController({ control, name: field });
  const { anchorId, error, isLocked, notice, scheduleSave } = useApplicationField(field);
  const [localFile, setLocalFile] = useState<File | null>(null);
  const upload = useMutation({ mutationFn: (file: File) => uploadApplicationDocument(file, DOCUMENT_TYPES[field]) });
  const { types, formats, maxBytes } = DOCUMENT_RULES[rule];
  const stored = controller.value;

  const handleFile = (file: File) => {
    setLocalFile(file);
    upload.mutate(file, {
      onSuccess: (ref) => {
        controller.onChange(ref);
        scheduleSave();
      },
    });
  };

  return (
    <div id={anchorId} className="flex flex-col gap-xs">
      <FileDropZone
        label={isOptional ? `${label} ${t("optional")}` : label}
        acceptedTypes={types}
        formatsLabel={formats}
        maxBytes={maxBytes}
        recommendation={recommendation}
        file={upload.isSuccess || upload.isPending ? localFile : null}
        existingFile={stored ? { name: stored.fileName, thumbnailUrl: null } : null}
        onFileChange={handleFile}
        errorMessage={upload.isError ? t("upload.failed") : error}
        isDisabled={isLocked || upload.isPending}
        notice={notice}
      />
      {upload.isPending && (
        <p role="status" className="text-body-sm text-ink-subtle">
          {t("upload.uploading")}
        </p>
      )}
    </div>
  );
}
