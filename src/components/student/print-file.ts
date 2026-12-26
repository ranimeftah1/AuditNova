import {
  chapterHtml,
  list,
  para,
  print,
  section,
  table,
  written,
} from "@/components/memo/print-memo";
import { academicYear } from "@/components/student/defense-source";
import { INNOVATION_NAMES, PROTOTYPE_NAMES } from "@/components/student/ProjectEditors";
import { levelName } from "@/components/student/StudentCards";
import { TOOL_NAMES } from "@/components/student/ToolShell";
import { escapeHtml as e } from "@/lib/export-html-pdf";
import { fmtDate } from "@/lib/format-time";
import i18n from "@/lib/i18n";
import type { MemoChapter } from "@/lib/memo/content";
import type { StudentFile } from "@/lib/student.functions";
import type { GradPath } from "@/lib/student/paths";
import {
  referenceLine,
  sortedReferences,
  type StudentTool,
  type StudentWorks,
} from "@/lib/student/works";
import { tr } from "@/lib/tr";

const texts = (rows: [string, string][]) =>
  rows
    .filter(([, v]) => written(v))
    .map(([k, v]) => section(tr(k), para(v)))
    .join("");
const ideas = (title: string, items: string[], tag = "ul") => {
  const kept = items.filter(written);
  return kept.length ? section(tr(title), list(kept, tag)) : "";
};

function research(c: StudentWorks["research"]) {
  const chapters = c.chapters.filter((x) => written(x.title));
  return (
    texts([["الإشكالية", c.question]]) +
    ideas("الأسئلة الفرعية", c.subQuestions, "ol") +
    ideas("الفرضيات", c.hypotheses, "ol") +
    ideas("الأهداف", c.goals) +
    texts([
      ["المنهج والأدوات", c.method],
      ["ميدان الدراسة والعينة", c.field],
    ]) +
    (chapters.length
      ? section(
          tr("خطة الفصول"),
          table(
            [tr("الفصل"), tr("التاريخ")],
            chapters.map((x) => [x.title, x.due ? fmtDate(`${x.due}T12:00:00`) : "—"]),
          ),
        )
      : "")
  );
}

function innovation(c: StudentWorks["innovation"]) {
  const team = c.team.filter((t) => written(t.name));
  return (
    texts([
      ["المشكلة", c.problem],
      ["الحل", c.solution],
    ]) +
    ideas(
      "نوع الابتكار",
      c.kinds.map((k) => tr(INNOVATION_NAMES[k])),
    ) +
    texts([["ما الجديد مقارنة بالموجود", c.difference]]) +
    ideas("القيم المقترحة", c.values) +
    texts([["إمكانية النمو", c.growth]]) +
    (team.length
      ? section(
          tr("الفريق"),
          table(
            [tr("الاسم"), tr("التخصص والخبرة"), tr("دوره في المشروع")],
            team.map((t) => [t.name, t.skill, t.role]),
          ),
        )
      : "")
  );
}

function prototype(c: StudentWorks["prototype"]) {
  const tests = c.tests.filter((t) => written(t.what) || written(t.result));
  return (
    (c.state ? section(tr("أين وصل النموذج؟"), para(tr(PROTOTYPE_NAMES[c.state]))) : "") +
    texts([
      ["ما الذي يعمل اليوم", c.description],
      ["رابط النموذج أو الفيديو", c.link],
    ]) +
    (tests.length
      ? section(
          tr("التجارب"),
          table(
            [tr("ماذا جُرِّب"), tr("مع من"), tr("النتيجة")],
            tests.map((t) => [t.what, t.who, t.result]),
          ),
        )
      : "") +
    ideas("ما بقي إنجازه", c.next, "ol")
  );
}

function patent(c: StudentWorks["patent"]) {
  const searches = c.searches.filter((s) => written(s.found) || written(s.words));
  return (
    texts([
      ["عنوان الاختراع", c.title],
      ["المجال التقني", c.field],
      ["حالة التقنية السابقة", c.prior],
      ["وصف الاختراع", c.solution],
    ]) +
    ideas("المطالب", c.claims, "ol") +
    texts([["الملخص", c.abstract]]) +
    ideas("قائمة الرسوم", c.drawings, "ol") +
    (searches.length
      ? section(
          tr("البحث عن الأسبقية"),
          table(
            [tr("القاعدة"), tr("كلمات البحث"), tr("أقرب نتيجة ورقمها"), tr("الفرق مع اختراعي")],
            searches.map((s) => [s.base, s.words, s.found, s.difference]),
          ),
        )
      : "")
  );
}

/** One tool as HTML, every text escaped. Empty when nothing is written. */
export function toolHtml(works: StudentWorks, tool: StudentTool): string {
  switch (tool) {
    case "research":
      return research(works.research);
    case "references": {
      const items = sortedReferences(works.references.items).map(referenceLine);
      return items.length ? list(items, "ol") : "";
    }
    case "innovation":
      return innovation(works.innovation);
    case "prototype":
      return prototype(works.prototype);
    case "patent":
      return patent(works.patent);
    case "defense":
      return works.defense.slides
        .map((s, i) => section(`${i + 1}. ${s.title}`, s.points.length ? list(s.points) : ""))
        .join("");
  }
}

type Part = { title: string; tools?: StudentTool[]; chapters?: MemoChapter[]; idea?: boolean };

/**
 * The order of the printed file. For a startup it follows the six parts of the
 * universities' guide to decision 1275, with the canvas as an annex.
 */
export const FILE_PARTS: Record<GradPath, Part[]> = {
  academic: [
    { title: "الموضوع", idea: true },
    { title: "خطة البحث", tools: ["research"] },
    { title: "المراجع", tools: ["references"] },
  ],
  micro: [
    { title: "تقديم المشروع", idea: true },
    { title: "دراسة السوق", chapters: ["market"] },
    { title: "تحليل SWOT", chapters: ["swot"] },
    { title: "نموذج العمل BMC", chapters: ["bmc"] },
    { title: "الدراسة التقنية", chapters: ["technical"] },
    { title: "التكاليف والإيرادات", chapters: ["costs"] },
    { title: "الخطة المالية", chapters: ["financial"] },
  ],
  startup: [
    { title: "تقديم المشروع", idea: true },
    { title: "الجوانب الابتكارية", tools: ["innovation"] },
    { title: "التحليل الاستراتيجي للسوق", chapters: ["market", "swot"] },
    { title: "خطة الإنتاج والتنظيم", chapters: ["technical"] },
    { title: "الخطة المالية", chapters: ["costs", "financial"] },
    { title: "النموذج الأولي التجريبي", tools: ["prototype"] },
    { title: "ملحق: نموذج العمل BMC", chapters: ["bmc"] },
  ],
  patent: [
    { title: "تقديم المشروع", idea: true },
    { title: "ملف البراءة", tools: ["patent"] },
    { title: "النموذج الأولي", tools: ["prototype"] },
    { title: "ملحق: نموذج العمل BMC", chapters: ["bmc"] },
  ],
};

/** The parts of the file that hold something, as HTML. */
export function fileParts(file: Pick<StudentFile, "works" | "memo">, path: GradPath) {
  return FILE_PARTS[path].flatMap((p) => {
    const inner = (p.chapters ?? []).map((c) => {
      const html = chapterHtml(file.memo, c);
      // Two chapters under one title keep their own names.
      return html && (p.chapters?.length ?? 0) > 1
        ? `<h3>${e(i18n.t(`cde.modules.${c}.title`))}</h3>${html}`
        : html;
    });
    const html =
      (p.idea && written(file.memo.project.summary) ? para(file.memo.project.summary) : "") +
      (p.tools ?? []).map((t) => toolHtml(file.works, t)).join("") +
      inner.join("");
    return html
      ? [{ title: tr(p.title), html, tools: p.tools ?? [], chapters: p.chapters ?? [] }]
      : [];
  });
}

function coverPage(file: StudentFile) {
  const { info, path } = file.journey;
  const names = info.students
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const kind =
    path === "academic" ? tr("مذكرة تخرج") : tr("مذكرة تخرج: شهادة جامعية – مشروع مؤسسة اقتصادية");
  const level = levelName(info.level);
  return `<div class="page-cover">
    <p>${e(tr("الجمهورية الجزائرية الديمقراطية الشعبية"))}<br />${e(tr("وزارة التعليم العالي والبحث العلمي"))}</p>
    ${info.university ? `<p class="strong" dir="auto">${e(info.university)}</p>` : ""}
    <p class="kind">${e(kind)}</p>
    ${level || info.field ? `<p dir="auto">${e([level && tr(level), info.field].filter(Boolean).join(" — "))}</p>` : ""}
    <h1 dir="auto">${e(file.memo.project.title || tr("مذكرة مشروع"))}</h1>
    <div class="who">
      ${names.length ? `<div><strong>${e(tr("من إعداد"))}</strong>${names.map((n) => `<br />${e(n)}`).join("")}</div>` : ""}
      ${info.supervisor ? `<div><strong>${e(tr("تحت إشراف"))}</strong><br />${e(info.supervisor)}</div>` : ""}
    </div>
    <p class="year">${e(tr("السنة الجامعية {{v0}}", { v0: academicYear() }))}</p>
  </div>`;
}

const COVER_STYLE = `<style>
  .page-cover { min-height: 250mm; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10mm; break-after: page; font-size: 14px; }
  .page-cover h1 { font-size: 30px; color: #001448; border-block: 3px solid #001448; padding: 8mm 4mm; width: 100%; margin: 14mm 0; }
  .page-cover .strong { font-weight: 700; font-size: 17px; margin: 0; }
  .page-cover .kind { font-size: 16px; margin: 6mm 0 0; }
  .page-cover .who { display: flex; justify-content: space-between; width: 100%; text-align: start; line-height: 1.9; }
  .page-cover .year { margin-top: auto; }
</style>`;

/** The whole file with its cover, or one tool alone. */
export function printStudentFile(file: StudentFile, only?: StudentTool) {
  const title = file.memo.project.title || tr("مذكرة مشروع");
  if (only) {
    const name = tr(TOOL_NAMES[only].title);
    print(title, `<h2>${e(name)} — ${e(title)}</h2>${toolHtml(file.works, only)}`, false);
    return;
  }
  const parts = fileParts(file, file.journey.path ?? "academic");
  print(
    title,
    COVER_STYLE +
      coverPage(file) +
      parts.map((p, i) => `<h2>${i + 1}. ${e(p.title)}</h2>${p.html}`).join(""),
    false,
  );
}
