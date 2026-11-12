"use client";

import { useTranslations } from "next-intl";

const SUPPORTING_DOCUMENT_PREFIX = "SUPPORTING_DOCUMENT_";

/**
 * Names a document from its Identity `documentId` (`ID_CARD_FRONT`, `SUPPORTING_DOCUMENT_2`...),
 * used by the document viewer tabs and the audit log. Unknown ids are shown as they are.
 */
export function useDocumentLabel(): (documentId: string) => string {
  const t = useTranslations("AdminUi.documents.types");
  return (documentId) => {
    if (documentId === "ID_CARD_FRONT") return t("ID_CARD_FRONT");
    if (documentId === "ID_CARD_BACK") return t("ID_CARD_BACK");
    if (documentId === "BUSINESS_LICENSE") return t("BUSINESS_LICENSE");
    if (documentId.startsWith(SUPPORTING_DOCUMENT_PREFIX)) {
      const position = Number(documentId.slice(SUPPORTING_DOCUMENT_PREFIX.length));
      if (Number.isInteger(position) && position > 0) return t("SUPPORTING_DOCUMENT", { position });
    }
    return documentId;
  };
}
