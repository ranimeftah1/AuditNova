import type PptxGenJS from "pptxgenjs";
import { academicYear, defenseSource } from "@/components/student/defense-source";
import { computeFinancialPlan } from "@/lib/financial-plan";
import { planProgress } from "@/lib/memo/content";
import type { StudentFile } from "@/lib/student.functions";
import { currentLang, tr } from "@/lib/tr";

const NAVY = "001448";
const BLUE = "0B63F6";
const GREY = "5B6780";
const PALE = "EEF3FD";
/** On every Windows, with or without Office, and it holds Arabic. */
const FONT = "Arial";

/**
 * Writes the slides as a PowerPoint file, editable in PowerPoint, LibreOffice or
 * Google Slides. Everything is made in the browser: nothing is sent anywhere.
 */
export async function exportDefense(file: StudentFile) {
  const { default: Pptx } = await import("pptxgenjs");
  const pptx = new Pptx();
  const rtl = currentLang() === "ar";
  const align = rtl ? "right" : "left";
  const lang = { ar: "ar-DZ", fr: "fr-FR", en: "en-GB" }[currentLang()];
  const base = { fontFace: FONT, align, rtlMode: rtl, lang } as const;
  pptx.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 inches
  pptx.rtlMode = rtl;
  const title = file.memo.project.title || tr("مذكرة مشروع");
  pptx.title = title;
  pptx.author = defenseSource(file).info.students || "AuditNova";

  const { slides } = file.works.defense;
  const plan = file.memo.plan;
  const years = plan && planProgress(plan).done > 0 ? computeFinancialPlan(plan).years : null;

  slides.forEach((s, i) => {
    const page = pptx.addSlide();
    if (s.note.trim()) page.addNotes(s.note);
    if (s.key === "cover" || s.key === "thanks") {
      page.background = { color: NAVY };
      page.addText(s.title, {
        ...base,
        x: 0.9,
        y: s.key === "cover" ? 2.1 : 2.9,
        w: 11.5,
        h: 1.7,
        fontSize: s.title.length > 60 ? 32 : 42,
        bold: true,
        color: "FFFFFF",
        valign: "middle",
        fit: "shrink",
      });
      if (s.points.length) {
        page.addText(
          s.points.map((text) => ({ text, options: { breakLine: true } })),
          {
            ...base,
            x: 0.9,
            y: 4.1,
            w: 11.5,
            h: 1.8,
            fontSize: 20,
            color: "C9D6F2",
            valign: "top",
          },
        );
      }
      if (s.key === "cover") {
        page.addText(tr("السنة الجامعية {{v0}}", { v0: academicYear() }), {
          ...base,
          x: 0.9,
          y: 6.5,
          w: 11.5,
          h: 0.5,
          fontSize: 14,
          color: "C9D6F2",
        });
      }
      return;
    }

    page.background = { color: "FFFFFF" };
    page.addText(s.title, {
      ...base,
      x: 0.7,
      y: 0.5,
      w: 11.9,
      h: 0.9,
      fontSize: 32,
      bold: true,
      color: NAVY,
      valign: "middle",
      fit: "shrink",
    });
    const chart = s.key === "years" && years;
    // The figures of the five years read better as bars; the lines stay beside them.
    const textBox = chart
      ? { x: rtl ? 7.4 : 0.7, y: 1.7, w: 5.2, h: 4.9 }
      : { x: 0.7, y: 1.7, w: 11.9, h: 4.9 };
    if (chart) {
      const labels = chart.map((_, y) => tr("السنة {{v0}}", { v0: y + 1 }));
      page.addChart(
        pptx.ChartType.bar,
        [
          { name: tr("المبيعات"), labels, values: chart.map((y) => Math.round(y.revenue)) },
          { name: tr("النتيجة"), labels, values: chart.map((y) => Math.round(y.netResult)) },
        ],
        {
          x: rtl ? 0.7 : 6.1,
          y: 1.7,
          w: 6.4,
          h: 4.9,
          barDir: "col",
          chartColors: [BLUE, "F2A33A"],
          showLegend: true,
          legendPos: "b",
          legendFontFace: FONT,
          catAxisLabelFontFace: FONT,
          valAxisLabelFontFace: FONT,
          valAxisLabelFormatCode: "#,##0",
          valGridLine: { color: "E3E8F2", size: 0.5 },
        },
      );
    }
    if (s.points.length) {
      const size = s.points.length > 6 || s.points.some((p) => p.length > 140) ? 18 : 22;
      page.addText(
        s.points.map((text) => ({
          text,
          options: { bullet: { indent: 18 }, breakLine: true, paraSpaceAfter: 10 },
        })),
        {
          ...base,
          ...textBox,
          fontSize: chart ? 16 : size,
          color: "1B2744",
          valign: "top",
          fit: "shrink",
        },
      );
    }
    page.addText(title, {
      ...base,
      x: 0.7,
      y: 6.95,
      w: 10.5,
      h: 0.35,
      fontSize: 11,
      color: GREY,
    });
    page.addText(String(i + 1), {
      fontFace: FONT,
      x: rtl ? 0.7 : 11.9,
      y: 6.95,
      w: 0.7,
      h: 0.35,
      fontSize: 11,
      color: GREY,
      align: rtl ? "left" : "right",
    });
  });

  if (file.journey.path !== "academic") annexCanvas(pptx, file, base);
  await pptx.writeFile({ fileName: `${fileName(title)}.pptx` });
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

/** The canvas after the last slide, for the question that always comes. */
function annexCanvas(
  pptx: PptxGenJS,
  file: StudentFile,
  base: { fontFace: string; align: "right" | "left"; rtlMode: boolean; lang: string },
) {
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
  page.addText(tr("ملحق: نموذج العمل BMC"), {
    ...base,
    x: 0.5,
    y: 0.25,
    w: 12.3,
    h: 0.6,
    fontSize: 22,
    bold: true,
    color: NAVY,
  });
  const cw = 12.33 / 5;
  const ch = 6.2 / 3;
  for (const [id, cx, cy, w, h] of boxes) {
    // The canvas reads from the partners to the customers, on the side the page starts.
    const x = base.rtlMode ? 5 - cx - w : cx;
    page.addText(
      [
        {
          text: tr(BOX_NAMES[id]),
          options: { bold: true, color: NAVY, fontSize: 12, breakLine: true },
        },
        ...bmc[id].slice(0, 5).map((text) => ({
          text,
          options: { fontSize: 10, color: "1B2744", breakLine: true },
        })),
      ],
      {
        ...base,
        x: 0.5 + x * cw,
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
