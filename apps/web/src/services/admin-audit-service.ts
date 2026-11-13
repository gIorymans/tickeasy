import { API_PATHS } from "@/config/api";
import type { SpringPageDto } from "@/lib/api/types";
import { identityDataRequest } from "@/lib/identity/client";
import type {
  AuditEntry,
  AuditLogDto,
  DocumentPage,
  DocumentRecordType,
  DocumentViewDto,
} from "@/types/admin";

/** Largest page Identity accepts (`PageRequest.MAX_SIZE`); a record's log has no pager. */
const AUDIT_LOG_PAGE_SIZE = 100;

function toAuditEntry(dto: AuditLogDto): AuditEntry {
  return {
    id: dto.id,
    occurredAt: dto.occurredAt,
    actorName: dto.actor ? (dto.actor.name ?? dto.actor.accountId) : null,
    action: dto.action,
    documentIds: dto.metadata?.documentIds ?? [],
    supplementFields: dto.metadata?.fields ?? [],
    rejectionReason: dto.metadata?.reason ?? null,
    note: dto.note,
  };
}

/** The object key, and so the URL path, keeps the extension of the uploaded file. */
function isPdfUrl(url: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

/**
 * Audit log of one record, newest first.
 * @param recordId id of an organizer application, organization or change request
 * @throws ApiError when the call failed
 */
export async function fetchAuditLog(recordId: string, signal?: AbortSignal): Promise<AuditEntry[]> {
  const query = new URLSearchParams({ targetId: recordId, page: "0", size: String(AUDIT_LOG_PAGE_SIZE) });
  const page = await identityDataRequest<SpringPageDto<AuditLogDto>>(`${API_PATHS.adminAuditLogs}?${query}`, {
    signal,
  });
  return page.content.map(toAuditEntry);
}

/**
 * Opens the documents of a record. Identity records the opening in the audit log before it issues
 * the short-lived URLs, so documents are never loaded before the admin asks.
 * @throws ApiError `ADMIN_DOCUMENT_RECORD_NOT_FOUND`, `ADMIN_DOCUMENT_NOT_AVAILABLE` or another failure
 */
export async function openRecordDocuments(
  recordType: DocumentRecordType,
  recordId: string,
): Promise<DocumentPage[]> {
  const dto = await identityDataRequest<DocumentViewDto>(API_PATHS.adminDocumentViews, {
    method: "POST",
    body: JSON.stringify({ recordType, recordId }),
  });
  return dto.documents.map((document) => ({
    id: document.documentId,
    url: document.url,
    isPdf: isPdfUrl(document.url),
  }));
}
