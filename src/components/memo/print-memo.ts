import type { Memo } from "@/lib/cde.functions";
import type { BmcBlockId } from "@/lib/bmc";
import { SWOT_BOXES } from "@/components/memo/zones";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { computeFinancialPlan, formatDzd } from "@/lib/financial-plan";
import { fmtDate } from "@/lib/format-time";
import i18n from "@/lib/i18n";
import {
  costTotals,
  MEMO_CHAPTERS,
  planProgress,
  progressOf,
  type MemoChapter,
  type MemoContent,
} from "@/lib/memo/content";
import { joinDigits } from "@/lib/student/slide-layout";
import { currentLang, tr } from "@/lib/tr";

/** Every text of the page goes through here: escaped, its numbers kept in one piece. */
export const e = (text: string) => escapeHtml(joinDigits(text));
export const para = (text: string) => `<p class="text" dir="auto">${e(text)}</p>`;
export const list = (items: string[], tag = "ul") =>
  `<${tag}>${items.map((x) => `<li dir="auto">${e(x)}</li>`).join("")}</${tag}>`;
export const table = (head: string[], rows: string[][], foot?: string[]) => `<table>
  <thead><tr>${head.map((h) => `<th>${e(h)}</th>`).join("")}</tr></thead>
  <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${e(c)}</td>`).join("")}</tr>`).join("")}</tbody>
  ${foot ? `<tfoot><tr>${foot.map((c) => `<td>${e(c)}</td>`).join("")}</tr></tfoot>` : ""}
</table>`;
export const section = (title: string, body: string) => `<h4>${e(title)}</h4>${body}`;
export const written = (s: string) => s.trim().length > 0;

function market(c: MemoContent["market"]) {
  const texts: [string, string][] = [
    ["حجم السوق", c.size],
    ["العرض والطلب", c.demand],
    ["الفئة المستهدفة", c.target],
    ["قنوات التوزيع", c.channels],
  ];
  const rivals = c.competitors.filter((r) => written(r.name));
  return (
    texts
      .filter(([, v]) => written(v))
      .map(([k, v]) => section(tr(k), para(v)))
      .join("") +
    (rivals.length
      ? section(
          tr("المنافسون"),
          table(
            [tr("المنافس"), tr("ما يتقنه"), tr("ما ينقصه")],
            rivals.map((r) => [r.name, r.strengths, r.weaknesses]),
          ),
        )
      : "")
  );
}

function swot(c: MemoContent["swot"]) {
  const cell = (i: number) =>
    `<td class="box"><strong>${e(tr(SWOT_BOXES[i].name))}</strong>${list(c[SWOT_BOXES[i].id])}</td>`;
  return `<table class="canvas half"><tr>${cell(0)}${cell(1)}</tr><tr>${cell(2)}${cell(3)}</tr></table>`;
}

export function canvasTable(c: MemoContent["bmc"]) {
  const cell = (id: BmcBlockId, attrs = "") =>
    `<td class="box" ${attrs}><strong>${e(i18n.t(`bmc.blocks.${id}`))}</strong>${list(c[id])}</td>`;
  const tall = 'rowspan="2" colspan="2"';
  return `<table class="canvas">
    <tr>${cell("keyPartners", tall)}${cell("keyActivities", 'colspan="2"')}${cell("valuePropositions", tall)}${cell("customerRelationships", 'colspan="2"')}${cell("customerSegments", tall)}</tr>
    <tr>${cell("keyResources", 'colspan="2"')}${cell("channels", 'colspan="2"')}</tr>
    <tr>${cell("costStructure", 'colspan="5"')}${cell("revenueStreams", 'colspan="5"')}</tr>
  </table>`;
}

function technical(c: MemoContent["technical"]) {
  const people = c.people.filter((r) => written(r.role));
  const equipment = c.equipment.filter((r) => written(r.name));
  const tasks = c.schedule.filter((r) => written(r.task));
  const total = equipment.reduce((s, r) => s + r.qty * r.price, 0);
  return [
    people.length &&
      section(
        tr("الموارد البشرية"),
        table(
          [tr("الوظيفة"), tr("العدد")],
          people.map((r) => [r.role, String(r.count)]),
        ),
      ),
    equipment.length &&
      section(
        tr("المعدات"),
        table(
          [tr("التجهيز"), tr("العدد"), tr("سعر الوحدة (دج)"), tr("المجموع")],
          equipment.map((r) => [
            r.name,
            String(r.qty),
            formatDzd(r.price),
            formatDzd(r.qty * r.price),
          ]),
          [tr("المجموع"), "", "", formatDzd(total)],
        ),
      ),
    c.process.length && section(tr("خطوات العمل"), list(c.process, "ol")),
    tasks.length &&
      section(
        tr("رزنامة الانطلاق"),
        table(
          [tr("المهمة"), tr("تبدأ في الشهر"), tr("مدتها بالأشهر")],
          tasks.map((r) => [r.task, String(r.start), String(r.months)]),
        ),
      ),
    written(c.location) && section(tr("الموقع"), para(c.location)),
  ]
    .filter(Boolean)
    .join("");
}

function costs(c: MemoContent["costs"]) {
  const t = costTotals(c);
  const amounts = (title: string, rows: MemoContent["costs"]["monthly"], total: number) => {
    const used = rows.filter((r) => written(r.label) || r.amount);
    return used.length
      ? section(
          title,
          table(
            [tr("البند"), tr("المبلغ (دج)")],
            used.map((r) => [r.label, formatDzd(r.amount)]),
            [tr("المجموع"), formatDzd(total)],
          ),
        )
      : "";
  };
  const sales = c.revenue.filter((r) => written(r.label) || r.qty * r.price);
  return (
    amounts(tr("الاستثمار"), c.investments, t.investment) +
    amounts(tr("المصاريف كل شهر"), c.monthly, t.costs) +
    (sales.length
      ? section(
          tr("المبيعات كل شهر"),
          table(
            [tr("المنتج أو الخدمة"), tr("الكمية في الشهر"), tr("سعر الوحدة (دج)"), tr("المجموع")],
            sales.map((r) => [
              r.label,
              String(r.qty),
              formatDzd(r.price),
              formatDzd(r.qty * r.price),
            ]),
            [tr("المجموع"), "", "", formatDzd(t.revenue)],
          ),
        )
      : "") +
    (t.revenue && t.costs
      ? `<p class="text"><strong>${e(tr("ما يبقى كل شهر:"))} ${e(formatDzd(t.result))}</strong>${
          t.payback
            ? ` — ${e(tr("مدة استرجاع الاستثمار: حوالي {{v0}} شهر", { v0: t.payback }))}`
            : ""
        }</p>`
      : "")
  );
}

export function planTable(plan: NonNullable<Memo["plan"]>) {
  const r = computeFinancialPlan(plan);
  const rows: [string, (y: (typeof r.years)[number]) => number][] = [
    ["revenue", (y) => y.revenue],
    ["direct", (y) => -y.directPurchases],
    ["gross", (y) => y.grossMargin],
    ["external", (y) => -y.externalCharges],
    ["payroll", (y) => -y.payroll],
    ["ebitda", (y) => y.ebitda],
    ["depreciation", (y) => -y.depreciation],
    ["net", (y) => y.netResult],
  ];
  return (
    table(
      [tr("البند"), ...r.years.map((_, i) => tr("السنة {{v0}}", { v0: i + 1 }))],
      rows.map(([key, of]) => [
        i18n.t(`financialPlan.pl.${key}`),
        ...r.years.map((y) => formatDzd(of(y))),
      ]),
    ) +
    (r.breakEven.breakEvenQuantity
      ? `<p class="text">${e(
          tr("نقطة التعادل: {{v0}} وحدة في السنة، والكمية المتوقعة {{v1}}.", {
            v0: r.breakEven.breakEvenQuantity.toLocaleString("fr-FR"),
            v1: r.breakEven.expectedQuantity.toLocaleString("fr-FR"),
          }),
        )}</p>`
      : "") +
    `<p class="meta">${e(tr("النتائج قبل الضريبة على الأرباح."))}</p>`
  );
}

const STYLES = `
  body { font-size: 12.5px; }
  .cover { border-bottom: 3px solid #001448; padding-bottom: 14px; margin-bottom: 18px; }
  .cover h1 { margin: 0; font-size: 26px; color: #001448; }
  .cover .meta { text-align: start; }
  h2 { font-size: 18px; color: #001448; margin: 26px 0 8px; break-after: avoid; }
  h4 { font-size: 13px; margin: 14px 0 4px; break-after: avoid; }
  .text { white-space: pre-wrap; margin: 4px 0 10px; }
  ul, ol { margin: 4px 0; padding-inline-start: 18px; }
  th, td { text-align: start; }
  tfoot td { font-weight: 700; background: #eff6ff; }
  tr, .box { break-inside: avoid; }
  .canvas { table-layout: fixed; }
  .canvas td { background: #fff !important; border: 1.5px solid #001448; vertical-align: top; height: 92px; font-size: 11px; }
  .canvas strong { display: block; color: #001448; font-size: 12px; margin-bottom: 4px; }
  .canvas ul { padding-inline-start: 14px; margin: 0; }
  .canvas.half td { width: 50%; height: 120px; }
`;

/** One canvas on one page: larger boxes, to read or to write on by hand. */
const LANDSCAPE = `
  @page { size: A4 landscape; margin: 10mm; }
  .cover { padding-bottom: 8px; margin-bottom: 8px; }
  .canvas td { height: 150px; font-size: 13px; }
  .canvas strong { font-size: 14px; }
`;

export function print(title: string, body: string, landscape: boolean) {
  const lang = currentLang();
  openPrintDocument(
    buildPrintHtml({
      title,
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      // Last in the page, so it wins over the A4 portrait of the shared styles.
      extraStyles: STYLES + (landscape ? LANDSCAPE : ""),
      body,
    }),
  );
}

const cover = (title: string, summary: string) => `<div class="cover">
  <h1 dir="auto">${e(title)}</h1>
  <p class="meta">${e(tr("مذكرة مشروع"))} — ${e(fmtDate(new Date().toISOString()))}</p>
  ${summary ? para(summary) : ""}
</div>`;

/** One chapter as HTML, every text escaped: for the printed memo and for whoever only reads it. */
export function chapterHtml(memo: Memo, chapter: MemoChapter): string {
  const { parts, plan } = memo;
  if (chapter === "financial") return plan && planProgress(plan).done > 0 ? planTable(plan) : "";
  const bodies: Record<Exclude<MemoChapter, "financial">, () => string> = {
    market: () => market(parts.market),
    swot: () => swot(parts.swot),
    bmc: () => canvasTable(parts.bmc),
    technical: () => technical(parts.technical),
    costs: () => costs(parts.costs),
  };
  const { extra } = parts[chapter];
  const own = progressOf(chapter, parts[chapter]).done > 0 ? bodies[chapter]() : "";
  return own + extra.map((x) => section(tr(x.title), para(x.text))).join("");
}

/** The whole memo, or some of its chapters, ready to print or save as PDF. */
export function printMemo(memo: Memo, only: MemoChapter[] = MEMO_CHAPTERS) {
  const { project } = memo;
  const started = only
    .map((c) => [c, chapterHtml(memo, c)] as const)
    .filter(([, html]) => html.length > 0);
  const chapters = started.map(([c, html], i) => {
    const number = only.length > 1 ? `${i + 1}. ` : "";
    return `<h2>${number}${e(i18n.t(`cde.modules.${c}.title`))}</h2>${html}`;
  });
  const title = project.title || tr("مذكرة مشروع");
  print(
    title,
    cover(title, only.length > 1 ? project.summary : "") + chapters.join(""),
    only.length === 1 && only[0] === "bmc",
  );
}

/** The canvas alone, for a startup that has no memo. */
export function printCanvas(title: string, content: MemoContent["bmc"]) {
  print(
    title,
    cover(title, "") + `<h2>${e(i18n.t("cde.modules.bmc.title"))}</h2>` + canvasTable(content),
    true,
  );
}
