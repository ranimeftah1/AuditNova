import { Loader2, Pencil } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { MemoProject } from "@/lib/cde.functions";
import { tr } from "@/lib/tr";

/** The words of the form; a research memo has a subject where a project has an idea. */
const WORDS = {
  project: {
    start: "ابدأ باسم المشروع وفكرته. تكتبهما مرة واحدة، وتستعملهما كل الأدوات.",
    title: "اسم المشروع",
    summary: "الفكرة في سطرين أو ثلاثة",
    help: "ماذا تبيع، لمن، وأين؟ المساعد الذكي يعتمد على هذا الوصف.",
    save: "احفظ المشروع",
    begin: "ابدأ المذكرة",
    edit: "عدّل المشروع",
  },
  research: {
    start: "ابدأ بعنوان المذكرة وموضوعها. تكتبهما مرة واحدة، وتستعملهما كل الأدوات.",
    title: "عنوان المذكرة",
    summary: "الموضوع في سطرين أو ثلاثة",
    help: "ماذا تدرس، أين، ولماذا يهم؟ المساعد الذكي يعتمد على هذا الوصف.",
    save: "احفظ العنوان",
    begin: "ابدأ المذكرة",
    edit: "عدّل العنوان",
  },
} as const;

/** The project itself, written once for every tool: its name and the idea behind it. */
export function ProjectCard({
  project,
  onSave,
  words = "project",
  children,
}: {
  project: MemoProject;
  onSave: (project: MemoProject) => Promise<unknown>;
  words?: keyof typeof WORDS;
  children?: ReactNode;
}) {
  const say = WORDS[words];
  const named = project.title.trim().length > 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MemoProject | null>(null);
  const [saving, setSaving] = useState(false);
  const form = draft ?? project;
  const open = editing || !named;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ title: form.title.trim(), summary: form.summary.trim() });
      setEditing(false);
      setDraft(null);
    } catch {
      // The page has already said why; what was typed stays in the form.
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl bg-secondary p-5 text-secondary-foreground md:p-7">
      {open ? (
        <form onSubmit={(e) => void submit(e)} className="max-w-3xl space-y-4">
          {!named && <p className="text-lg font-semibold">{tr(say.start)}</p>}
          <div className="space-y-1.5">
            <Label htmlFor="project-title">{tr(say.title)}</Label>
            <Input
              id="project-title"
              dir="auto"
              required
              minLength={2}
              maxLength={200}
              className="border-white/30 bg-white/10 text-base text-inherit"
              value={form.title}
              onChange={(e) => setDraft({ ...form, title: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-summary">{tr(say.summary)}</Label>
            <Textarea
              id="project-summary"
              dir="auto"
              rows={4}
              maxLength={8000}
              aria-describedby="project-summary-help"
              className="border-white/30 bg-white/10 text-base text-inherit"
              value={form.summary}
              onChange={(e) => setDraft({ ...form, summary: e.target.value })}
            />
            <p id="project-summary-help" className="text-sm opacity-80">
              {tr(say.help)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={saving || form.title.trim().length < 2}
              className="bg-white text-slate-900 hover:bg-white/90 focus-visible:ring-white"
            >
              {saving && <Loader2 className="me-1 h-4 w-4 animate-spin" />}
              {tr(named ? say.save : say.begin)}
            </Button>
            {named && (
              <Button
                type="button"
                variant="ghost"
                className="hover:bg-white/10 hover:text-inherit"
                onClick={() => {
                  setDraft(null);
                  setEditing(false);
                }}
              >
                {tr("تراجع")}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-2xl font-bold">
                <bdi>{project.title}</bdi>
              </h2>
              {project.summary && (
                <p
                  dir="auto"
                  className="mt-1.5 line-clamp-3 max-w-prose text-sm leading-relaxed opacity-90"
                >
                  {project.summary}
                </p>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 border-white/40 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit"
              onClick={() => setEditing(true)}
            >
              <Pencil className="me-1 h-3.5 w-3.5" /> {tr(say.edit)}
            </Button>
          </div>
          {children}
        </div>
      )}
    </section>
  );
}
