import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { listLegalTexts } from "@/lib/tax.functions";
import { fmtMonth } from "@/lib/format-time";
import { RULE_TOPICS, RULES_CHECKED, searchRules, TOPIC_NAMES } from "@/lib/tax/rules-2026";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/legal-library")({
  head: () => ({
    meta: [{ title: tr("المكتبة القانونية — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: LegalLibraryPage,
});

function LegalLibraryPage() {
  const textsFn = useTypedServerFn(listLegalTexts);
  const [q, setQ] = useState("");
  const { data: texts, error } = useQuery({ queryKey: ["legal-texts"], queryFn: () => textsFn() });
  const rules = searchRules(q, (r) => `${tr(r.title)} ${tr(r.text)} ${tr(r.ref)}`);
  const needle = q.trim().toLowerCase();
  const added = (texts ?? []).filter(
    (d) => !needle || `${d.title} ${d.category} ${d.content}`.toLowerCase().includes(needle),
  );
  const [y, m] = RULES_CHECKED.split("-").map(Number);

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-4 md:p-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold">{tr("المكتبة القانونية")}</h1>
          <p className="text-muted-foreground">
            {tr("القواعد التي تحسب بها أدواتك، بكلمات بسيطة، ومرجع كل واحدة تحتها.")}
          </p>
        </div>
        <Input
          type="search"
          dir="auto"
          aria-label={tr("ابحث في القواعد")}
          placeholder={tr("مثال: تسبيق، IFU، timbre")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <p className="rounded-lg bg-warning/10 p-3 text-sm">
          {tr(
            "ملخص راجعناه في {{v0}}. قانون المالية 2027 وُقّع في 20 ديسمبر 2026، ونراجع القواعد عليه بعد نشره في الجريدة الرسمية. النص الرسمي هو الحَكَم دائماً.",
            { v0: fmtMonth(y, m) },
          )}
        </p>
      </div>

      {rules.length === 0 && added.length === 0 && (
        <p className="text-muted-foreground">
          {tr("لا قاعدة بهذه الكلمات. جرّب كلمة واحدة، أو اسأل المساعد الذكي.")}
        </p>
      )}
      {RULE_TOPICS.map((topic) => {
        const here = rules.filter((r) => r.topic === topic);
        if (!here.length) return null;
        return (
          <section key={topic} aria-labelledby={`topic-${topic}`}>
            <h2 id={`topic-${topic}`} className="border-b pb-2 text-lg font-bold">
              {tr(TOPIC_NAMES[topic])}
            </h2>
            {here.map((r) => (
              <article key={r.id} className="border-b py-4 last:border-b-0">
                <h3 className="font-semibold">{tr(r.title)}</h3>
                <p className="mt-1 max-w-[70ch]">{tr(r.text)}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  <span>
                    {tr("المرجع:")} {tr(r.ref)}
                  </span>
                  {r.to && (
                    <Link to={r.to} className="font-medium text-primary hover:underline">
                      {tr("افتح الأداة")}
                    </Link>
                  )}
                </p>
              </article>
            ))}
          </section>
        );
      })}
      {error && (
        <p role="alert" className="text-destructive">
          {tr((error as Error).message)}
        </p>
      )}
      {added.length > 0 && (
        <section aria-labelledby="added-texts">
          <h2 id="added-texts" className="border-b pb-2 text-lg font-bold">
            {tr("نصوص أضافتها الإدارة")}
          </h2>
          {added.map((d) => (
            <article key={d.id} className="border-b py-4 last:border-b-0" dir="auto">
              <h3 className="font-semibold">{d.title}</h3>
              <p className="text-sm text-muted-foreground">
                {d.category}
                {d.year ? ` ${d.year}` : ""}
              </p>
              <p className="mt-1 max-w-[70ch] whitespace-pre-line">{d.content}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
