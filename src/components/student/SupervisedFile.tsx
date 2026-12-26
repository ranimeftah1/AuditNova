import { Printer } from "lucide-react";
import { ChapterComments, useMemoComments } from "@/components/memo/ChapterComments";
import { printStudentFile } from "@/components/student/print-file";
import { readingParts } from "@/components/student/reading";
import { countdown } from "@/components/student/StudentCards";
import { Button } from "@/components/ui/button";
import type { StudentFile } from "@/lib/student.functions";
import { PATHS } from "@/lib/student/paths";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** The whole file, to read; under each part, what the supervisor says about it. */
export default function SupervisedFile({
  file,
  ownerId,
}: {
  file: StudentFile & { name: string };
  ownerId: string;
}) {
  const { journey, memo } = file;
  const { data: comments } = useMemoComments(ownerId);
  const parts = readingParts(file);
  const left = journey.defenseOn ? countdown(journey.defenseOn) : null;
  const open = (id: string) =>
    (comments ?? []).filter((c) => c.chapter === id && !c.resolved_at).length;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav
        aria-label={tr("أجزاء الملف")}
        className="rounded-2xl border bg-card p-3 lg:sticky lg:top-20"
      >
        <ol className="space-y-0.5 text-sm">
          {parts.map((p) => (
            <li key={p.id}>
              <a
                href={`#part-${p.id}`}
                className="flex items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={cn(!p.html && "text-muted-foreground")}>{p.title}</span>
                {open(p.id) > 0 && (
                  <span
                    className="font-semibold text-primary tabular-nums"
                    title={tr("{{v0}} ملاحظات لم تُعالج", { v0: open(p.id) })}
                  >
                    {open(p.id)}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-w-0 space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold" dir="auto">
              {memo.project.title || tr("لم يكتب العنوان بعد")}
            </h1>
            <p className="mt-1 text-muted-foreground">
              <bdi>{file.name}</bdi> — {tr(PATHS[journey.path ?? "micro"].name)}
              {left && <> — {tr("المناقشة: {{v0}}", { v0: left.text })}</>}
            </p>
            {memo.project.summary && (
              <p className="mt-3 max-w-2xl whitespace-pre-wrap" dir="auto">
                {memo.project.summary}
              </p>
            )}
          </div>
          <Button variant="outline" onClick={() => printStudentFile(file)}>
            <Printer aria-hidden /> {tr("اطبع الملف كاملاً")}
          </Button>
        </header>

        {parts.map((p) => (
          <section key={p.id} id={`part-${p.id}`} className="scroll-mt-20 space-y-3">
            <div className="rounded-2xl border bg-card p-5">
              <h2 className="mb-3 text-lg font-bold">{p.title}</h2>
              {p.html ? (
                // Built by print-memo and print-file, which escape every text.
                <div className="memo-html" dangerouslySetInnerHTML={{ __html: p.html }} />
              ) : (
                <p className="text-muted-foreground">{tr("لم يُكتب بعد.")}</p>
              )}
            </div>
            <ChapterComments chapter={p.id} ownerId={ownerId} />
          </section>
        ))}
      </div>
    </div>
  );
}
