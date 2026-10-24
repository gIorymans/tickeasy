"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { useOrgEventList } from "@/hooks/use-org-event-list";
import { OrgPageContainer } from "../org-page";
import { useOrgWorkspace } from "../org-workspace-context";
import { DisabledReasonButton } from "../ui/disabled-reason-button";
import { EmptyState } from "../ui/empty-state";
import { EventListFilters } from "./event-list-filters";
import { EventListGroup } from "./event-list-group";
import { EventListSkeleton } from "./event-list-skeleton";

/** Organization's default screen: action-first ledger, status filters and honest data states. */
export function EventListScreen() {
  const t = useTranslations("OrgEventList");
  const { can, isSuspended, membership } = useOrgWorkspace();
  const list = useOrgEventList();
  const { query } = list;
  const isEmpty = query.isSuccess && list.events.length === 0;
  const isUnassigned = isEmpty && membership.role === "EVENT_MANAGER";
  const createAction = can("createEvents") && (isSuspended
    ? <DisabledReasonButton label={t("create")} reason={t("suspended")} />
    : <ButtonLink href={`${ORG_ROUTES.eventEditor}/new`} size="compact"><Plus aria-hidden size={20} strokeWidth={1.75} />{t("create")}</ButtonLink>);

  return <OrgPageContainer>
    <div className="flex items-start justify-between gap-lg">
      <h1 className="pt-xs text-headline-lg text-ink">{t("title")}</h1>
      {!isEmpty && <div className="max-w-reading-max">{createAction}</div>}
    </div>
    {(query.data !== undefined && !isEmpty) && <EventListFilters events={list.matching} keyword={list.keyword} filter={list.filter}
      onKeywordChange={list.setKeyword} onFilterChange={list.setFilter} />}
    {query.isPending && <EventListSkeleton label={t("loading")} />}
    {query.isError && <div role="alert" className="flex flex-col items-start gap-md bg-danger-surface p-lg">
      <p className="text-body-sm text-ink">{t("loadError")}</p>
      <Button variant="secondary" size="compact" onClick={() => void query.refetch()} disabled={query.isFetching}>
        {query.isFetching ? t("retrying") : t("retry")}
      </Button>
    </div>}
    {isEmpty && <EmptyState message={isUnassigned ? t("unassigned") : t("empty")} action={createAction} />}
    {query.data !== undefined && !isEmpty && <>
      <p role="status" className="text-body-sm text-ink-subtle">{t("resultCount", { count: list.filtered.length })}</p>
      {list.filtered.length === 0 ? <EmptyState message={t("noMatches")} action={
        <Button variant="secondary" size="compact" onClick={list.resetFilters}>{t("resetFilters")}</Button>
      } /> : <div className="flex min-w-0 flex-col gap-2xl">{list.groups.map((group) =>
        <EventListGroup key={`${group.key}-${list.filter}-${list.keyword}`} groupKey={group.key} events={group.events} now={list.now}
          expandArchive={list.filter !== "all" || list.keyword.trim().length > 0} />)}</div>}
    </>}
  </OrgPageContainer>;
}
