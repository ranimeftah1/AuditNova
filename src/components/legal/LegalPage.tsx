import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { currentLang } from "@/lib/tr";
import type { LegalDoc } from "@/lib/legal-content";

/** A long-form legal page (privacy policy, terms) in the current language. */
export function LegalPage({ docs }: { docs: Record<"ar" | "fr" | "en", LegalDoc> }) {
  const doc = docs[currentLang()];
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="container mx-auto max-w-3xl flex-1 px-4 py-14">
        <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{doc.updated}</p>
        <p className="mt-6 text-lg leading-relaxed">{doc.intro}</p>
        {doc.sections.map((s) => (
          <section key={s.h} className="mt-10">
            <h2 className="text-xl font-bold">{s.h}</h2>
            {s.list && (
              <ul className="mt-3 list-disc space-y-2 ps-6 leading-relaxed text-foreground/90">
                {s.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
            {s.p?.map((para) => (
              <p key={para} className="mt-3 leading-relaxed text-foreground/90">
                {para}
              </p>
            ))}
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
