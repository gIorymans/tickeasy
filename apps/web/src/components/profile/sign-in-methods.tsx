"use client";

import { useTranslations } from "next-intl";
import type { ProfileDto } from "@/types/profile";

/** Linked sign-in methods, one row each. The phone is never one of them (rule 2.1). */
export function SignInMethods({
    methods,
}: {
    methods: ProfileDto["linked_methods"];
}) {
    const t = useTranslations("Profile.methods");
    return (
        <div className="space-y-sm">
            <h3 className="text-label-lg">{t("title")}</h3>
            <ul className="divide-y divide-border border-t border-border">
                {methods.map((method) => (
                    <li key={method} className="space-y-xs py-md">
                        <p className="text-label-md">
                            {method === "GOOGLE" ? t("google") : t("email")}
                        </p>
                        <p className="text-body-sm text-ink-subtle">
                            {method === "GOOGLE"
                                ? t("googleDetail")
                                : t("emailDetail")}
                        </p>
                    </li>
                ))}
            </ul>
        </div>
    );
}
