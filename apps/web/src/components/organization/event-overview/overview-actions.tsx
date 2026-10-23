"use client";

import { orgEventEditorPath, orgEventPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { Link } from "@/i18n/navigation";
import type { OrgEvent } from "@/types/organization";
import { useOrgWorkspace } from "../org-workspace-context";
import { useOverviewCopy } from "./overview-copy";

/** Pending work rises above figures on phones; finance is only rendered for organization managers. */
export function OverviewActions({ event }: { event: OrgEvent }) {
  const c = useOverviewCopy();
  const needsCreator = event.state === "DRAFT" || event.state === "REJECTED";
  const tasks = [
    ...(needsCreator ? [{
      label: event.state === "DRAFT" ? c.draft : c.rejected,
      href: orgEventEditorPath(event.id),
      pending: false
    }] : []),
    ...(event.changeRequest?.status === "REJECTED" ? [{
      label: c.changeRejected,
      href: orgEventPath(event.id, "info"),
      pending: true
    }] : []),
    ...(event.state === "SALE_PAUSED" ? [{
      label: c.paused,
      href: orgEventPath(event.id, "info"),
      pending: true
    }] : []),
  ];
  return <aside aria-labelledby="overview-todo-heading" className={tasks.length ? "min-w-0" : "hidden min-w-0 lg:block"}>
    <section className="bg-surface p-lg md:p-xl">
      <h2 id="overview-todo-heading" className="text-headline-sm">
        {c.todo}
      </h2>
      {tasks.length ? <ul className="mt-md divide-y divide-border">
        {tasks.map((task) => <li key={task.label} className="py-md text-body-sm">
          <Link href={task.href} className="inline-flex min-h-tap-min items-center text-label-md underline underline-offset-4">
            {task.label}
          </Link>
          {task.pending && <p className="mt-xs text-ink-subtle">
            {c.infoPending}
          </p>}
        </li>)}
      </ul> : <p className="mt-md text-body-sm text-ink-muted">
        {event.state === "PENDING_APPROVAL" ? c.pending : c.noTodo}
      </p>}
    </section>
  </aside>;
}

/** Fee details stay after the sales sections on phones, independent of actionable work. */
export function OverviewFees({ event }: { event: OrgEvent }) {
  const c = useOverviewCopy();
  const f = useOrgFormatters();
  const { can } = useOrgWorkspace();
  if (!can("viewFinance") || event.feeRateBp === null || !event.feeLockedAt) return null;
  return <section aria-labelledby="overview-fee-heading" className="border-t border-border-strong px-lg py-xl md:px-xl">
    <h2 id="overview-fee-heading" className="text-label-md">
      {c.fee}
    </h2>
    <p className="mt-sm text-figure-md tabular-nums">
      {f.formatRateBp(event.feeRateBp)}
    </p>
    <p className="mt-sm text-body-sm text-ink-muted">
      {c.locked}{" "}
      {f.describeDate(event.feeLockedAt).shortDate}
    </p>
    <p className="mt-md text-body-sm text-ink-subtle">
      {c.feeNote}
    </p>
  </section>;
}
