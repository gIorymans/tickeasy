import { Link } from "@/i18n/navigation";

interface AuthSwitchLinkProps {
  /** "Chưa có tài khoản?" */
  question: string;
  /** "Đăng ký" */
  linkLabel: string;
  href: string;
}

/** Bottom line of an account screen that leads to the other one (sign-in and sign-up). */
export function AuthSwitchLink({ question, linkLabel, href }: AuthSwitchLinkProps) {
  return (
    <p className="text-body-md text-ink-muted">
      {question}{" "}
      <Link
        href={href}
        className="inline-flex min-h-tap-min items-center text-label-lg text-ink underline underline-offset-4"
      >
        {linkLabel}
      </Link>
    </p>
  );
}
