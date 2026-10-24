"use client";
import { Button } from "@/components/ui/button";
import { SkeletonBlock } from "../ui/skeleton-block";
import { usePromotionsCopy } from "./promotions-copy";

/** Static loading structure and actionable error used by list and separate editor routes. */
export function PromotionsState({ loading, retry, retrying }: { loading: boolean; retry: () => void; retrying: boolean }) {
  const t = usePromotionsCopy();
  if (loading) return <div role="status" className="flex flex-col gap-lg"><p>{t.loading}</p><SkeletonBlock className="h-4xl" /><SkeletonBlock className="h-4xl" /><SkeletonBlock className="h-4xl" /></div>;
  return <div role="alert" className="flex flex-col items-start gap-lg"><p>{t.loadError}</p><Button variant="secondary" size="compact" disabled={retrying} onClick={retry}>{t.retry}</Button></div>;
}
