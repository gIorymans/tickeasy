/** "hoặc" between the email form and the Google button. */
export function AuthDivider({ label }: { label: string }) {
  return (
    <p className="flex items-center gap-md text-body-sm text-ink-subtle">
      <span aria-hidden className="h-px flex-1 bg-border" />
      {label}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </p>
  );
}
