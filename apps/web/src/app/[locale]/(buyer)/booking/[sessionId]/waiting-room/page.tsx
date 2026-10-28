import { Suspense } from "react";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { WaitingRoomScreen } from "@/components/waiting-room/waiting-room-screen";
import { WaitingRoomSkeleton } from "@/components/waiting-room/waiting-room-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("waitingRoom");

/**
 * Virtual waiting room of one session (TASK 06), opened from "Chọn vé" on the event page when
 * the event uses it. Under `/booking`, so the proxy sends guests to sign-in with a `returnUrl`.
 */
export default async function WaitingRoomPage() {
  await resolvePageLocale();
  return (
    <Suspense
      fallback={
        <Container className="py-2xl md:py-3xl">
          <div className="mx-auto w-full max-w-[36rem] rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
            <WaitingRoomSkeleton />
          </div>
        </Container>
      }
    >
      <WaitingRoomScreen />
    </Suspense>
  );
}
