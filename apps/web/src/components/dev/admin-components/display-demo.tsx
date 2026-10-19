"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode, AdminDateTime, AdminMoney, AdminSlaDue } from "@/components/admin/ui/admin-cells";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { AdminDataTable, type AdminColumn } from "@/components/admin/ui/admin-data-table";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useSystemParameters } from "@/hooks/use-admin-review";
import { SETTLEMENT_TONE, ORGANIZER_APPLICATION_TONE } from "@/lib/admin/status";
import { MOCK_SETTLEMENTS, type SettlementRowDto } from "@/mocks/admin-review.mock";
import type { OrganizerApplicationStatus, SettlementStatus } from "@/types/admin";
import { DEV_COMPONENTS_PATH } from "./dev-paths";

// Dev tool, not a product screen: headers and labels are Vietnamese only.
const HOUR_MS = 3_600_000;
const SETTLEMENT_STATUSES: SettlementStatus[] = ["CALCULATED", "ON_HOLD", "APPROVED", "PARTIALLY_PAID", "PAID", "CANCELLED"];
const APPLICATION_STATUSES: OrganizerApplicationStatus[] = ["DRAFT", "SUBMITTED", "REVIEWING", "NEEDS_INFO", "APPROVED", "REJECTED", "EXPIRED"];
const CONFIRM_LATENCY_MS = 900;

type SortKey = "payoutDueAt" | "netAmount";

/** Money cells with negative amounts, status tags, codes, SLA states, dates and the confirmation dialog. */
export function DisplayDemo() {
  const tSettlement = useTranslations("AdminStatus.settlement");
  const tApplication = useTranslations("AdminStatus.organizerApplication");
  const parameters = useSystemParameters();
  const dueSoonHours = parameters.data?.slaDueSoonHours ?? 24;
  // Read once when the demo mounts: SLA cells do not tick (ADMIN_DESIGN.md Components).
  const [nowMs] = useState(() => Date.now());
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>({ key: "payoutDueAt", direction: "asc" });
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [suspended, setSuspended] = useState<string | null>(null);

  const sortedSettlements = [...MOCK_SETTLEMENTS].sort((a, b) => {
    const factor = sort.direction === "asc" ? 1 : -1;
    const diff =
      sort.key === "payoutDueAt" ? a.payout_due_at.localeCompare(b.payout_due_at) : a.org_net_amount - b.org_net_amount;
    return diff * factor;
  });

  const columns: AdminColumn<SettlementRowDto>[] = [
    { id: "event", header: "Sự kiện", cell: (row) => row.event_name },
    { id: "organization", header: "Ban tổ chức", isSecondary: true, cell: (row) => row.organization_name },
    { id: "code", header: "Mã quyết toán", isSecondary: true, cell: (row) => <AdminCode value={row.id.slice(0, 8).toUpperCase()} /> },
    {
      id: "payoutDueAt",
      header: "Hạn giải ngân (D+15)",
      sortKey: "payoutDueAt",
      align: "end",
      cell: (row) => <AdminDateTime value={row.payout_due_at} />,
    },
    { id: "refunded", header: "Tiền hoàn", align: "end", cell: (row) => <AdminMoney amount={row.refunded_amount} /> },
    {
      id: "netAmount",
      header: "Doanh thu ròng",
      sortKey: "netAmount",
      align: "end",
      cell: (row) => <AdminMoney amount={row.org_net_amount} emphasis />,
    },
    {
      id: "status",
      header: "Trạng thái",
      cell: (row) => <AdminStatusTag tone={SETTLEMENT_TONE[row.status]} label={tSettlement(row.status)} />,
    },
  ];

  const slaSamples = [
    { label: "Còn hơn 1 ngày làm việc", dueAt: new Date(nowMs + 30 * 24 * HOUR_MS).toISOString() },
    { label: "Sắp hết (dưới ngưỡng tham số)", dueAt: new Date(nowMs + 5 * HOUR_MS).toISOString() },
    { label: "Quá hạn vài giờ", dueAt: new Date(nowMs - 3 * HOUR_MS).toISOString() },
    { label: "Quá hạn nhiều ngày", dueAt: new Date(nowMs - 6 * 24 * HOUR_MS).toISOString() },
  ];

  return (
    <div className="flex flex-col gap-admin-2xl">
      <section className="flex flex-col gap-admin-md">
        <h2 className="text-admin-title-md text-admin-ink">Ô tiền, ô mã, ngày giờ</h2>
        <AdminDataTable
          caption="Quyết toán mẫu"
          columns={columns}
          rows={sortedSettlements}
          state={{ status: "ready" }}
          getRowKey={(row) => row.id}
          getRowLabel={(row) => row.event_name}
          getRowHref={() => DEV_COMPONENTS_PATH}
          sort={sort}
          onSort={(key) => {
            if (key !== "payoutDueAt" && key !== "netAmount") return;
            setSort((current) => ({
              key,
              direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
            }));
          }}
          empty={{ message: "Không có quyết toán cần xử lý." }}
          phone={{ statusColumnId: "status", fieldColumnIds: ["payoutDueAt", "netAmount", "refunded"] }}
        />
      </section>

      <section className="flex flex-col gap-admin-md">
        <h2 className="text-admin-title-md text-admin-ink">Thẻ trạng thái</h2>
        <div className="flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
          <p className="text-admin-label-md text-admin-ink-muted">Hồ sơ ban tổ chức</p>
          <div className="flex flex-wrap gap-admin-sm">
            {APPLICATION_STATUSES.map((status) => (
              <AdminStatusTag key={status} tone={ORGANIZER_APPLICATION_TONE[status]} label={tApplication(status)} />
            ))}
          </div>
          <p className="text-admin-label-md text-admin-ink-muted">Quyết toán</p>
          <div className="flex flex-wrap gap-admin-sm">
            {SETTLEMENT_STATUSES.map((status) => (
              <AdminStatusTag key={status} tone={SETTLEMENT_TONE[status]} label={tSettlement(status)} />
            ))}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-admin-md">
        <h2 className="text-admin-title-md text-admin-ink">Hạn SLA theo ngày làm việc</h2>
        <p className="text-admin-body-sm text-admin-ink-muted">
          Ngưỡng sắp hết lấy từ tham số hệ thống: {dueSoonHours} giờ. Thứ Bảy, Chủ nhật không tính.
        </p>
        <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-admin-lg gap-y-admin-sm rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg text-admin-body-md">
          {slaSamples.map((sample) => (
            <div key={sample.label} className="contents">
              <dt className="text-admin-ink-muted">{sample.label}</dt>
              <dd className="text-right">
                <AdminSlaDue dueAt={sample.dueAt} dueSoonHours={dueSoonHours} nowMs={nowMs} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col items-start gap-admin-md">
        <h2 className="text-admin-title-md text-admin-ink">Hộp thoại xác nhận</h2>
        {suspended && <AdminNotice tone="info" message={suspended} />}
        <button type="button" onClick={() => setIsDialogOpen(true)} className={adminButtonVariants({ variant: "danger-outline" })}>
          Tạm khóa tổ chức
        </button>
        <AdminConfirmDialog
          isOpen={isDialogOpen}
          onClose={() => setIsDialogOpen(false)}
          title="Tạm khóa tổ chức Công ty TNHH Truyền thông và Giải trí Sân Khấu Việt?"
          consequences={[
            "4 sự kiện đang bán sẽ tạm dừng.",
            "Vé đã bán vẫn có hiệu lực; người mua vẫn yêu cầu hoàn vé theo chính sách.",
            "Không thể tạo hoặc gửi duyệt sự kiện mới.",
          ]}
          note={{ label: "Lý do tạm khóa", required: true }}
          confirmLabel="Tạm khóa tổ chức"
          pendingLabel="Đang tạm khóa..."
          tone="danger"
          onConfirm={async ({ note }) => {
            await new Promise((resolve) => setTimeout(resolve, CONFIRM_LATENCY_MS));
            setSuspended(`Tổ chức đã bị tạm khóa (mô phỏng). Lý do: ${note}`);
          }}
        />
      </section>
    </div>
  );
}
