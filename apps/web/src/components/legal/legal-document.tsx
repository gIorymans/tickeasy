import { useTranslations } from "next-intl";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Container } from "@/components/layout/container";
import { SUPPORT_CONTACT } from "@/config/site";
import { ROUTES } from "@/config/routes";
import type { LegalBlock, LegalDocument as LegalDocumentData, LegalSlug } from "@/content/legal/types";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { PrintButton } from "./print-button";

const DOCUMENTS: { slug: LegalSlug; href: string; titleKey: "termsOfUse" | "privacyPolicy" | "refundPolicy" }[] = [
  { slug: "terms", href: ROUTES.termsOfUse, titleKey: "termsOfUse" },
  { slug: "privacy", href: ROUTES.privacyPolicy, titleKey: "privacyPolicy" },
  { slug: "refund", href: ROUTES.refundPolicy, titleKey: "refundPolicy" },
];

function Block({ block, number }: { block: LegalBlock; number?: string }) {
  switch (block.type) {
    case "p":
      return (
        <p className="flex gap-md text-body-md text-ink">
          <span className="w-8 shrink-0 tabular-nums text-ink-subtle">{number}</span>
          <span className="min-w-0">{block.text}</span>
        </p>
      );
    case "list":
      return (
        <ul className="ml-[2.75rem] list-disc space-y-xs pl-lg text-body-md text-ink marker:text-ink-subtle">
          {block.items.map((item) => <li key={item}>{item}</li>)}
        </ul>
      );
    case "table":
      return (
        <div className="ml-[2.75rem] overflow-x-auto">
          <table className="w-full border-collapse text-left text-body-sm">
            {block.caption && <caption className="sr-only">{block.caption}</caption>}
            <thead>
              <tr>{block.head.map((cell) => <th key={cell} scope="col" className="border border-border-strong bg-neutral px-md py-sm text-label-md text-ink">{cell}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]} className="break-inside-avoid">
                  {row.map((cell, index) => index === 0
                    ? <th key={cell} scope="row" className="border border-border-strong px-md py-sm align-top text-label-md text-ink">{cell}</th>
                    : <td key={cell} className="border border-border-strong px-md py-sm align-top text-ink-muted">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "note":
      return <p className="ml-[2.75rem] border border-border-strong bg-neutral px-lg py-md text-body-sm text-ink-muted">{block.text}</p>;
  }
}

/** Paragraphs are numbered per section (1.1, 1.2, ...) so a clause can be cited. */
function numberParagraphs(blocks: LegalBlock[], section: number): { block: LegalBlock; number?: string }[] {
  let count = 0;
  return blocks.map((block) => (block.type === "p" ? { block, number: `${section}.${++count}` } : { block }));
}

interface LegalDocumentProps {
  doc: LegalDocumentData;
  current: LegalSlug;
}

/**
 * A legal text laid out as an A4 sheet: brand header, numbered clauses and a contents list beside
 * it on wide screens. The print stylesheet (globals.css) leaves only the sheet, so printing or
 * saving as PDF gives the same document.
 */
export function LegalDocument({ doc, current }: LegalDocumentProps) {
  const t = useTranslations("Legal");
  const tFooter = useTranslations("Footer");
  const { email, phone, address } = SUPPORT_CONTACT;
  const hasContact = email !== null || phone !== null || address !== null;

  return (
    <div className="bg-neutral py-xl md:py-2xl print:bg-surface print:py-0" data-legal-page>
      <Container>
        <div data-legal-chrome className="mb-xl flex flex-wrap items-center justify-between gap-md">
          <nav aria-label={t("documentsNav")}>
            <ul className="flex flex-wrap gap-sm">
              {DOCUMENTS.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={item.href}
                    aria-current={item.slug === current ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-tap-min items-center rounded-sm border px-lg text-label-md",
                      item.slug === current ? "border-ink bg-ink text-on-ink" : "border-border-strong bg-surface text-ink",
                    )}
                  >
                    {tFooter(item.titleKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <PrintButton label={t("print")} />
        </div>

        <div className="grid items-start gap-xl lg:grid-cols-[14rem_minmax(0,1fr)] print:block">
          <nav data-legal-chrome aria-labelledby="legal-toc" className="hidden lg:sticky lg:top-xl lg:block">
            <h2 id="legal-toc" className="mb-md text-label-lg text-ink">{t("tocHeading")}</h2>
            <ol className="flex flex-col border-l border-border-strong">
              {doc.sections.map((section, index) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="block py-sm pl-md text-body-sm text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info">
                    <span className="tabular-nums">{index + 1}.</span> {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article
            data-legal-sheet
            aria-labelledby="legal-title"
            className="mx-auto w-full min-w-0 max-w-[210mm] rounded-sm border border-border bg-surface px-lg py-xl sm:px-[16mm] sm:py-[18mm] lg:min-h-[297mm] print:max-w-none print:rounded-none print:border-0 print:p-0"
          >
            <header className="border-b-2 border-ink pb-lg">
              <div className="flex flex-wrap items-center justify-between gap-md">
                <BrandLogo />
                <dl className="flex gap-xl text-body-sm text-ink-muted">
                  <div><dt className="text-label-sm text-ink-subtle">{t("reference")}</dt><dd className="tabular-nums">{doc.code}</dd></div>
                  <div><dt className="text-label-sm text-ink-subtle">{t("version")}</dt><dd className="tabular-nums">{doc.version}</dd></div>
                  <div><dt className="text-label-sm text-ink-subtle">{t("updated")}</dt><dd className="tabular-nums">{doc.updated}</dd></div>
                </dl>
              </div>
              <h1 id="legal-title" className="mt-xl text-headline-lg text-ink">{doc.title}</h1>
              <p className="mt-md max-w-reading-max text-body-md text-ink-muted">{doc.summary}</p>
            </header>

            <div className="mt-xl flex flex-col gap-2xl">
              {doc.sections.map((section, sectionIndex) => {
                const numbered = numberParagraphs(section.blocks, sectionIndex + 1);
                return (
                  <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-xl">
                    <h2 id={`${section.id}-title`} className="flex gap-md text-headline-sm text-ink break-after-avoid">
                      <span className="w-8 shrink-0 tabular-nums">{sectionIndex + 1}.</span>
                      <span>{section.title}</span>
                    </h2>
                    <div className="mt-md flex flex-col gap-md">
                      {numbered.map(({ block, number }, blockIndex) => <Block key={blockIndex} block={block} number={number} />)}
                    </div>
                  </section>
                );
              })}
            </div>

            <footer className="mt-3xl break-inside-avoid border-t border-border-strong pt-lg text-body-sm text-ink-muted">
              {hasContact && (
                <section aria-labelledby="legal-contact" className="mb-lg">
                  <h2 id="legal-contact" className="text-label-md text-ink">{t("contactHeading")}</h2>
                  <ul className="mt-sm flex flex-col gap-xs">
                    {phone && <li>{t("contactPhone")}: {phone}</li>}
                    {email && <li>{t("contactEmail")}: <a href={`mailto:${email}`} className="underline underline-offset-4">{email}</a></li>}
                    {address && <li>{t("contactAddress")}: {address}</li>}
                  </ul>
                </section>
              )}
              <p>Tickeasy · {doc.title} · {doc.version}</p>
              <p className="text-ink-subtle">{t("footerNote")}</p>
            </footer>
          </article>
        </div>
      </Container>
    </div>
  );
}
