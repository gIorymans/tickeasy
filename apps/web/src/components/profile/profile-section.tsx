import type { ReactNode } from "react";

/** Flat profile section: compact heading column on desktop, single column on phones. */
export function ProfileSection({
    id,
    title,
    hint,
    children,
}: {
    id: string;
    title: string;
    hint: string;
    children: ReactNode;
}) {
    return (
        <section
            aria-labelledby={id}
            className="grid gap-xl border-b border-border p-lg last:border-0 md:grid-cols-12 md:p-2xl"
        >
            <div className="md:col-span-4">
                <h2 id={id} className="text-headline-md">
                    {title}
                </h2>
                <p className="mt-sm max-w-reading-max text-body-sm text-ink-subtle">
                    {hint}
                </p>
            </div>
            <div className="min-w-0 max-w-reading-max space-y-xl md:col-span-8">
                {children}
            </div>
        </section>
    );
}

/** Inline feedback stays next to the form that produced it. */
export function ProfileFeedback({
    error,
    success,
}: {
    error?: string | null;
    success?: string | null;
}) {
    if (error)
        return (
            <p role="alert" className="text-body-sm text-danger">
                {error}
            </p>
        );
    if (success)
        return (
            <p role="status" className="text-body-sm text-success">
                {success}
            </p>
        );
    return null;
}
