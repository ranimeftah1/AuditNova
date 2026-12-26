import type PptxGenJS from "pptxgenjs";
import { academicYear } from "@/components/student/defense-source";
import { computeFinancialPlan, formatDzd } from "@/lib/financial-plan";
import { planProgress } from "@/lib/memo/content";
import type { StudentFile } from "@/lib/student.functions";
import type { Slide } from "@/lib/student/defense";
import { allPairs, columnsOf, fitPoints, joinDigits, splitPoint } from "@/lib/student/slide-layout";
import { loadPptx } from "@/lib/browser-libs";
import { currentLang, tr } from "@/lib/tr";

const NAVY = "001448";
const BLUE = "0B63F6";
const SKY = "CFE0FF";
const PALE = "EEF3FD";
const INK = "1B2744";
const GREY = "5B6780";
const AMBER = "F2A33A";
/** On every Windows, with or without Office, and it holds Arabic. */
const FONT = "Arial";

/** The page is 13.33 × 7.5 inches; the band stands on the side where reading starts. */
const PAGE = { w: 13.33, h: 7.5, band: 0.35, edge: 0.95 };
const BODY = { y: 1.75, h: 4.85 };

type Box = PptxGenJS.TextPropsOptions;
type Run = PptxGenJS.TextProps;

/**
 * Writes the slides as a PowerPoint file, editable in PowerPoint, LibreOffice or
 * Google Slides. Everything is made in the browser: nothing is sent anywhere.
 * Returns the titles of the slides left out because nothing is written on them.
 */
export async function exportDefense(file: StudentFile): Promise<string[]> {
  const { default: Pptx } = await loadPptx();
  const pptx = new Pptx();
  const rtl = currentLang() === "ar";
  const type = {
    fontFace: FONT,
    align: rtl ? "right" : "left",
    rtlMode: rtl,
    lang: { ar: "ar-DZ", fr: "fr-FR", en: "en-GB" }[currentLang()],
  } as const;
  // The side of a paragraph is read on each run, not on the box that holds it.
  const run = (text: string, options: Box = {}): Run => ({
    text: joinDigits(text),
    options: { ...type, ...options },
  });
  /** Horizontal place counted from the side where reading starts. */
  const from = (start: number, w: number) => (rtl ? PAGE.w - start - w : start);

  pptx.layout = "LAYOUT_WIDE";
  pptx.rtlMode = rtl;
  const { info, path } = file.journey;
  const title = file.memo.project.title || tr("مذكرة مشروع");
  const names = info.students
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  pptx.title = title;
  pptx.author = names.join(", ") || "AuditNova";

  const all = file.works.defense.slides;
  const slides = all.filter((s) => s.key === "cover" || s.key === "thanks" || s.points.length > 0);
  const { plan } = file.memo;
  const years = plan && planProgress(plan).done > 0 ? computeFinancialPlan(plan).years : null;

  slides.forEach((s, i) => {
    const page = pptx.addSlide();
    if (s.note.trim()) page.addNotes(s.note);
    if (s.key === "cover") return cover(page, s);
    if (s.key === "thanks") return thanks(page, s);

    page.background = { color: "FFFFFF" };
    page.addShape(pptx.ShapeType.rect, {
      x: from(0, PAGE.band),
      y: 0,
      w: PAGE.band,
      h: PAGE.h,
      fill: { color: NAVY },
    });
    page.addText([run(s.title, { fontSize: 32, bold: true, color: NAVY })], {
      ...type,
      x: from(PAGE.edge, 11.6),
      y: 0.5,
      w: 11.6,
      h: 0.95,
      valign: "middle",
      margin: 0,
      fit: "shrink",
    });
    body(page, s);
    page.addText([run(title, { fontSize: 11, color: GREY })], {
      ...type,
      x: from(PAGE.edge, 9),
      y: 6.95,
      w: 9,
      h: 0.35,
      margin: 0,
    });
    page.addText(String(i + 1), {
      fontFace: FONT,
      x: from(PAGE.w - 1.2, 0.75),
      y: 6.95,
      w: 0.75,
      h: 0.35,
      margin: 0,
      fontSize: 11,
      color: GREY,
      align: rtl ? "left" : "right",
    });
  });

  if (path !== "academic") annexCanvas();
  await pptx.writeFile({ fileName: `${fileName(title)}.pptx` });
  return all.filter((s) => !slides.includes(s)).map((s) => s.title);

  function cover(page: PptxGenJS.Slide, s: Slide) {
    const side = 3.9;
    const wide = PAGE.w - side - 1.7;
    page.background = { color: NAVY };
    page.addShape(pptx.ShapeType.rect, {
      x: from(PAGE.w - side, side),
      y: 0,
      w: side,
      h: PAGE.h,
      fill: { color: BLUE },
    });
    const size = s.title.length > 90 ? 28 : s.title.length > 45 ? 34 : 46;
    page.addText([run(s.title, { fontSize: size, bold: true, color: "FFFFFF" })], {
      ...type,
      x: from(0.9, wide),
      y: 1.6,
      w: wide,
      h: 3.2,
      valign: "middle",
      margin: 0,
      fit: "shrink",
    });
    const kind = path === "academic" ? tr("مذكرة تخرج") : tr("شهادة جامعية – مشروع مؤسسة اقتصادية");
    page.addText([run(kind, { fontSize: 18, color: SKY })], {
      ...type,
      x: from(0.9, wide),
      y: 5,
      w: wide,
      h: 0.6,
      margin: 0,
    });
    const facts: [string, string[]][] = [
      [tr("من إعداد"), names],
      [tr("تحت إشراف"), [info.supervisor]],
      [tr("الجامعة والكلية"), [info.university, info.field]],
      [tr("السنة الجامعية"), [academicYear()]],
    ];
    const runs = facts
      .map(([label, values]) => [label, values.filter((v) => v.trim())] as const)
      .filter(([, values]) => values.length)
      .flatMap(([label, values]) => [
        run(label, { fontSize: 13, color: SKY, breakLine: true }),
        ...values.map((v, k) =>
          run(v, {
            fontSize: 18,
            bold: true,
            color: "FFFFFF",
            breakLine: true,
            paraSpaceAfter: k === values.length - 1 ? 16 : 0,
          }),
        ),
      ]);
    page.addText(runs, {
      ...type,
      x: from(PAGE.w - side + 0.4, side - 0.8),
      y: 0.8,
      w: side - 0.8,
      h: 5.9,
      valign: "middle",
      margin: 0,
      fit: "shrink",
    });
  }

  function thanks(page: PptxGenJS.Slide, s: Slide) {
    page.background = { color: NAVY };
    const middle = { fontFace: FONT, align: "center", rtlMode: rtl, lang: type.lang } as const;
    page.addText(
      [
        { text: s.title, options: { ...middle, fontSize: 44, bold: true, breakLine: true } },
        ...s.points.map((p) => ({
          text: joinDigits(p),
          options: { ...middle, fontSize: 20, color: SKY, breakLine: true },
        })),
        { text: title, options: { ...middle, fontSize: 18, color: SKY } },
      ],
      { ...middle, x: 0.9, y: 1.5, w: PAGE.w - 1.8, h: 4.5, valign: "middle", color: "FFFFFF" },
    );
  }

  function body(page: PptxGenJS.Slide, s: Slide) {
    const area = { x: from(PAGE.edge, 11.6), y: BODY.y, w: 11.6, h: BODY.h };
    if (s.key === "years" && years) {
      // Changed by hand, the slide says what the student wrote; the bars stay beside it.
      if (s.edited) {
        bars(page, { x: from(6.4, 6.15), y: BODY.y, w: 6.15, h: BODY.h });
        list(page, s.points, { x: from(PAGE.edge, 5.2), y: BODY.y, w: 5.2, h: BODY.h });
      } else {
        bars(page, { ...area, h: 3.2 });
        figures(page, { ...area, y: 5.1 });
      }
      return;
    }
    const pairs = s.key === "money" ? allPairs(s.points) : null;
    if (pairs) return cards(page, pairs);
    const columns = s.key === "model" ? columnsOf(s.points) : null;
    if (columns) return threeWays(page, columns);
    // One sentence alone is a statement, not a list.
    if (s.points.length === 1) {
      const { size } = fitPoints(s.points, area.w, 3);
      page.addText([run(s.points[0], { fontSize: Math.max(size, 28), color: INK })], {
        ...type,
        ...area,
        h: 3.6,
        valign: "middle",
        margin: 0,
        lineSpacingMultiple: 1.25,
        fit: "shrink",
      });
      return;
    }
    list(page, s.points, area);
  }

  function list(
    page: PptxGenJS.Slide,
    points: string[],
    at: Required<Pick<Box, "x" | "y" | "w" | "h">>,
  ) {
    const { size, after } = fitPoints(points, Number(at.w), Number(at.h));
    page.addText(
      points.flatMap((p) => {
        const line: Box = { fontSize: size, color: INK, paraSpaceAfter: after };
        const bullet: Box = { bullet: { characterCode: "25AA", indent: Math.round(size * 0.9) } };
        const pair = splitPoint(p);
        // What stands before the colon is the name of the thing: it reads first.
        return pair
          ? [
              run(`${pair.label}: `, { ...line, ...bullet, bold: true, color: NAVY }),
              run(pair.value, { ...line, ...bullet, breakLine: true }),
            ]
          : [run(p, { ...line, ...bullet, breakLine: true })];
      }),
      { ...type, ...at, valign: "top", margin: 0, fit: "shrink" },
    );
  }

  /** One card for each figure, three to a row. */
  function cards(page: PptxGenJS.Slide, pairs: { label: string; value: string }[]) {
    const perRow = pairs.length <= 4 && pairs.length !== 3 ? 2 : 3;
    const rows = Math.ceil(pairs.length / perRow);
    const gap = 0.3;
    const w = (11.6 - gap * (perRow - 1)) / perRow;
    const h = Math.min(2.2, (BODY.h - gap * (rows - 1)) / rows);
    pairs.forEach((p, i) => {
      const start = PAGE.edge + (i % perRow) * (w + gap);
      page.addText(
        [
          run(p.label, { fontSize: 16, color: GREY, breakLine: true }),
          run(p.value, { fontSize: p.value.length > 22 ? 22 : 28, bold: true, color: NAVY }),
        ],
        {
          ...type,
          shape: pptx.ShapeType.rect,
          x: from(start, w),
          y: BODY.y + Math.floor(i / perRow) * (h + gap),
          w,
          h,
          margin: 14,
          valign: "middle",
          fill: { color: PALE },
          fit: "shrink",
        },
      );
    });
  }

  /** The model in columns: for whom, what, how it earns. */
  function threeWays(page: PptxGenJS.Slide, columns: { label: string; items: string[] }[]) {
    const gap = 0.3;
    const w = (11.6 - gap * (columns.length - 1)) / columns.length;
    const h = columns.every((c) => c.items.join(" ").length < 110) ? 3.4 : BODY.h;
    columns.forEach((c, i) => {
      const { size, after } = fitPoints(c.items, w - 0.4, h - 1.2);
      page.addText(
        [
          run(c.label, {
            fontSize: 20,
            bold: true,
            color: BLUE,
            breakLine: true,
            paraSpaceAfter: 12,
          }),
          ...c.items.map((t) =>
            run(t, {
              fontSize: Math.min(24, size),
              color: INK,
              breakLine: true,
              paraSpaceAfter: Math.min(14, after),
            }),
          ),
        ],
        {
          ...type,
          shape: pptx.ShapeType.rect,
          x: from(PAGE.edge + i * (w + gap), w),
          y: BODY.y,
          w,
          h,
          margin: 14,
          valign: "top",
          fill: { color: PALE },
          fit: "shrink",
        },
      );
    });
  }

  function yearNames() {
    return years!.map((_, y) => tr("السنة {{v0}}", { v0: y + 1 }));
  }

  function bars(page: PptxGenJS.Slide, at: { x: number; y: number; w: number; h: number }) {
    const labels = yearNames();
    page.addChart(
      pptx.ChartType.bar,
      [
        { name: tr("المبيعات"), labels, values: years!.map((y) => Math.round(y.revenue)) },
        { name: tr("النتيجة"), labels, values: years!.map((y) => Math.round(y.netResult)) },
      ],
      {
        ...at,
        barDir: "col",
        barGapWidthPct: 60,
        chartColors: [BLUE, AMBER],
        // In Arabic the first year stands on the right, as it is read.
        catAxisOrientation: (rtl ? "maxMin" : "minMax") as "minMax",
        valAxisHidden: false,
        showLegend: true,
        legendPos: "t",
        legendFontFace: FONT,
        legendFontSize: 13,
        catAxisLabelFontFace: FONT,
        catAxisLabelFontSize: 13,
        valAxisLabelFontFace: FONT,
        valAxisLabelFontSize: 11,
        valAxisLabelFormatCode: "#,##0",
        valGridLine: { color: "E3E8F2", size: 0.5 },
        catGridLine: { style: "none" },
      },
    );
  }

  function figures(page: PptxGenJS.Slide, at: { x: number; y: number; w: number }) {
    const cell = (text: string, options: PptxGenJS.TableCellProps = {}): PptxGenJS.TableCell => ({
      text,
      options: { fontFace: FONT, fontSize: 14, align: "center", valign: "middle", ...options },
    });
    const head = { bold: true, color: "FFFFFF", fill: { color: NAVY } };
    const name = { bold: true, color: NAVY, align: type.align } as const;
    const row = (label: string, values: string[], first: PptxGenJS.TableCellProps, rest = {}) => {
      const cells = [cell(label, first), ...values.map((v) => cell(v, rest))];
      return rtl ? cells.reverse() : cells;
    };
    const money = (n: number) => joinDigits(formatDzd(n));
    page.addTable(
      [
        row("", yearNames(), head, head),
        row(
          tr("المبيعات"),
          years!.map((y) => money(y.revenue)),
          name,
          { color: INK },
        ),
        row(
          tr("النتيجة"),
          years!.map((y) => money(y.netResult)),
          name,
          { color: INK },
        ),
      ],
      { ...at, rowH: 0.48, border: { type: "solid", color: "D5DCEB", pt: 0.75 } },
    );
  }

  /** The canvas after the last slide, for the question that always comes. */
  function annexCanvas() {
    const { bmc } = file.memo.parts;
    const boxes: [keyof typeof BOX_NAMES, number, number, number, number][] = [
      ["keyPartners", 0, 0, 1, 2],
      ["keyActivities", 1, 0, 1, 1],
      ["keyResources", 1, 1, 1, 1],
      ["valuePropositions", 2, 0, 1, 2],
      ["customerRelationships", 3, 0, 1, 1],
      ["channels", 3, 1, 1, 1],
      ["customerSegments", 4, 0, 1, 2],
      ["costStructure", 0, 2, 2.5, 1],
      ["revenueStreams", 2.5, 2, 2.5, 1],
    ];
    if (boxes.filter(([id]) => bmc[id].length).length < 5) return;
    const page = pptx.addSlide();
    page.background = { color: "FFFFFF" };
    page.addText([run(tr("ملحق: نموذج العمل BMC"), { fontSize: 22, bold: true, color: NAVY })], {
      ...type,
      x: 0.5,
      y: 0.25,
      w: 12.3,
      h: 0.6,
      margin: 0,
    });
    const cw = 12.33 / 5;
    const ch = 6.2 / 3;
    for (const [id, cx, cy, w, h] of boxes) {
      const small = bmc[id].slice(0, 5).join(" ").length > 90;
      page.addText(
        [
          run(tr(BOX_NAMES[id]), { bold: true, color: NAVY, fontSize: 14, breakLine: true }),
          ...bmc[id]
            .slice(0, 5)
            .map((t) => run(t, { fontSize: small ? 10 : 13, color: INK, breakLine: true })),
        ],
        {
          ...type,
          shape: pptx.ShapeType.rect,
          x: from(0.5 + cx * cw, w * cw),
          y: 0.95 + cy * ch,
          w: w * cw,
          h: h * ch,
          valign: "top",
          margin: 5,
          fill: { color: id === "valuePropositions" ? PALE : "FFFFFF" },
          line: { color: NAVY, width: 1 },
          fit: "shrink",
        },
      );
    }
  }
}

/** Letters, digits and spaces only: what every system accepts in a file name. */
export function fileName(title: string): string {
  return (
    title
      .replace(/[^\p{L}\p{N} _-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "presentation"
  );
}

const BOX_NAMES = {
  keyPartners: "الشركاء",
  keyActivities: "الأنشطة",
  keyResources: "الموارد",
  valuePropositions: "القيمة المقترحة",
  customerRelationships: "العلاقة مع الزبائن",
  channels: "القنوات",
  customerSegments: "الزبائن",
  costStructure: "التكاليف",
  revenueStreams: "الإيرادات",
} as const;
