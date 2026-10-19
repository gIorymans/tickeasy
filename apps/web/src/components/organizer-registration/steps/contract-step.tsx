"use client";

import { useTranslations } from "next-intl";
import { useController, useFormContext } from "react-hook-form";
import { Checkbox } from "react-aria-components";
import { Check } from "lucide-react";
import { InlineError } from "@/components/feedback/inline-error";
import { SkeletonBlock } from "@/components/organization/ui/skeleton-block";
import { Button } from "@/components/ui/button";
import { useOrganizerContract } from "@/hooks/use-organizer-application";
import { cn } from "@/lib/cn";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { useApplicationField } from "../application-form-context";
import { StepSection } from "./step-section";

/**
 * Step 5: read and accept the organizer service contract (holding money, platform fee, gateway
 * fee, debt on cancellation). The accepted version is stored with the application (rule 3.1).
 */
export function ContractStep() {
  const t = useTranslations("OrganizerRegistration");
  const contract = useOrganizerContract();

  return (
    <StepSection title={t("contract.title")} description={t("contract.description")}>
      {contract.isPending && (
        <div role="status" aria-label={t("contract.loading")} className="flex flex-col gap-sm">
          <SkeletonBlock className="h-lg w-2/3" />
          <SkeletonBlock className="h-4xl" />
          <SkeletonBlock className="h-4xl" />
        </div>
      )}
      {contract.isError && (
        <InlineError
          message={t("contract.loadFailed")}
          action={
            <Button variant="secondary" size="compact" onClick={() => void contract.refetch()}>
              {t("retry")}
            </Button>
          }
        />
      )}
      {contract.data && (
        <>
          <article
            aria-labelledby="organizer-contract-title"
            className="flex max-h-[420px] flex-col gap-lg overflow-y-auto border border-border p-lg"
            tabIndex={0}
          >
            <div className="flex flex-col gap-xs">
              <h3 id="organizer-contract-title" className="text-label-lg text-ink">
                {contract.data.title}
              </h3>
              <p className="text-body-sm text-ink-subtle">
                {t("contract.version", { version: contract.data.version })}
              </p>
            </div>
            {contract.data.sections.map((section) => (
              <section key={section.heading} className="flex flex-col gap-xs">
                <h4 className="text-label-md text-ink">{section.heading}</h4>
                <p className="text-body-sm text-ink">{section.body}</p>
              </section>
            ))}
          </article>
          <AcceptContractField version={contract.data.version} />
        </>
      )}
    </StepSection>
  );
}

function AcceptContractField({ version }: { version: string }) {
  const t = useTranslations("OrganizerRegistration");
  const { control } = useFormContext<ApplicationFormValues>();
  const { field } = useController({ control, name: "acceptedContractVersion" });
  const { anchorId, error, isLocked, scheduleSave } = useApplicationField("acceptedContractVersion");
  const isAccepted = field.value === version;
  // An earlier acceptance of an older version does not count for the current contract.
  const acceptedOlder = field.value !== null && field.value !== version;

  return (
    <div id={anchorId} className="flex flex-col gap-xs">
      <Checkbox
        isSelected={isAccepted}
        isDisabled={isLocked}
        onChange={(selected) => {
          field.onChange(selected ? version : null);
          scheduleSave();
        }}
        className={({ isFocusVisible }) =>
          cn("flex cursor-pointer items-start gap-md rounded-sm py-xs", isFocusVisible && "ring-2 ring-info")
        }
      >
        {({ isSelected }) => (
          <>
            <span
              aria-hidden
              className={cn(
                "mt-[2px] inline-flex size-lg shrink-0 items-center justify-center rounded-sm border",
                isSelected ? "border-ink bg-ink text-on-ink" : "border-border-strong bg-surface",
              )}
            >
              {isSelected && <Check size={14} strokeWidth={2.5} />}
            </span>
            <span className="text-body-md text-ink">{t("contract.accept", { version })}</span>
          </>
        )}
      </Checkbox>
      {acceptedOlder && <p className="text-body-sm text-ink-subtle">{t("contract.newVersion")}</p>}
      {error && !acceptedOlder && <p className="text-body-sm text-danger">{error}</p>}
    </div>
  );
}
