"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface GoogleSignInButtonProps {
  /** "Đăng nhập bằng Google" or "Đăng ký bằng Google". */
  label: string;
  onPress: () => void;
  isPending: boolean;
  isDisabled?: boolean;
}

/**
 * Secondary button that starts Google sign-in. Text only: the Google mark would bring colours
 * that are not in DESIGN.md, and the screen keeps its single yellow button for the email form.
 */
export function GoogleSignInButton({ label, onPress, isPending, isDisabled = false }: GoogleSignInButtonProps) {
  const t = useTranslations("Auth");
  return (
    <Button variant="secondary" className="w-full" disabled={isPending || isDisabled} onClick={onPress}>
      {isPending ? t("googleRedirecting") : label}
    </Button>
  );
}
