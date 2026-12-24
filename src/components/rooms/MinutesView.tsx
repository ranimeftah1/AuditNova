import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtDate, fmtDateTime, fmtMoney, fmtMonth, joinFacts } from "@/lib/format-time";
import type { Minutes } from "@/lib/rooms-rules";
import { currentLang, tr } from "@/lib/tr";

const STATUS: Record<string, string> = {
  validated: "صادقت عليه المؤسسة",
  submitted: "مودع",
  paid: "مدفوع",
  requested: "ينتظر موافقة المؤسسة",
  draft: "مسودة",
  none: "لم يُصادق عليه بعد",
};

async function printMinutes(m: Minutes) {
  const {
    buildPrintHtml,
    escapeHtml: e,
    openPrintDocument,
  } = await import("@/lib/export-html-pdf");
  const row = (a: string, b: string) => `<tr><td>${e(a)}</td><td>${e(b)}</td></tr>`;
  const f = m.file;
  const body = `
    <div class="header-official"><h2>${e(tr("محضر جلسة"))}</h2><p class="meta">${e(m.title)}</p></div>
    <table>
      ${row(tr("بداية الجلسة"), fmtDateTime(m.openedAt))}
      ${row(tr("نهاية الجلسة"), fmtDateTime(m.closedAt))}
      ${row(tr("الحاضرون"), joinFacts(m.people.map((p) => p.name)))}
    </table>
    ${
      f
        ? `<h3>${e(tr("الملف"))}</h3><table>
      ${row(tr("المؤسسة"), f.company)}
      ${row(tr("التصريح"), `G50 ${fmtMonth(f.year, f.month)}`)}
      ${row(tr("المجموع عند فتح الغرفة"), fmtMoney(f.openingTotal))}
      ${row(tr("المجموع عند نهاية الجلسة"), fmtMoney(f.closingTotal))}
      ${row(tr("فواتير أُضيفت أثناء الجلسة"), String(f.invoicesAdded))}
      ${row(tr("حالة التصريح"), tr(STATUS[f.status] ?? f.status))}
    </table>`
        : ""
    }
    <h3>${e(tr("القرارات"))}</h3>
    ${
      m.decisions.length
        ? `<table><tr><th>${e(tr("القرار"))}</th><th>${e(tr("المسؤول"))}</th><th>${e(tr("الأجل"))}</th></tr>${m.decisions
            .map(
              (d) =>
                `<tr><td>${e(d.body)}</td><td>${e(d.assignee ?? "—")}</td><td>${e(d.due_date ? fmtDate(d.due_date) : "—")}</td></tr>`,
            )
            .join("")}</table>`
        : `<p>${e(tr("لم يُسجَّل أي قرار."))}</p>`
    }`;
  const lang = currentLang();
  openPrintDocument(
    buildPrintHtml({
      title: `${tr("محضر جلسة")} — ${m.title}`,
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      extraStyles: "th, td { text-align: start; }",
      body,
    }),
  );
}

export function MinutesView({ minutes: m }: { minutes: Minutes }) {
  const f = m.file;
  const facts: [string, string][] = [
    [tr("من"), fmtDateTime(m.openedAt)],
    [tr("إلى"), fmtDateTime(m.closedAt)],
  ];
  return (
    <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border bg-card p-6 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">{tr("محضر الجلسة")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {facts.map(([k, v]) => `${k} ${v}`).join(" ")}
          </p>
        </div>
        <Button variant="outline" onClick={() => void printMinutes(m)}>
          <Printer className="me-1 h-4 w-4" /> {tr("اطبع أو احفظ PDF")}
        </Button>
      </header>

      <section>
        <h3 className="font-bold">{tr("الحاضرون")}</h3>
        <p className="mt-1">{joinFacts(m.people.map((p) => p.name))}</p>
      </section>

      {f && (
        <section>
          <h3 className="font-bold">
            {tr("تصريح G50، {{v0}}", { v0: fmtMonth(f.year, f.month) })}
          </h3>
          <dl className="mt-2 divide-y rounded-xl border">
            {(
              [
                [tr("المجموع عند فتح الغرفة"), fmtMoney(f.openingTotal)],
                [tr("المجموع عند نهاية الجلسة"), fmtMoney(f.closingTotal)],
                [tr("فواتير أُضيفت أثناء الجلسة"), String(f.invoicesAdded)],
                [tr("حالة التصريح"), tr(STATUS[f.status] ?? f.status)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex flex-wrap justify-between gap-2 p-3">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </article>
  );
}
