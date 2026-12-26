import { createFileRoute, Link } from "@tanstack/react-router";
import { DefenseEditor } from "@/components/student/DefenseEditor";
import {
  InnovationEditor,
  PatentEditor,
  PrototypeEditor,
} from "@/components/student/ProjectEditors";
import { ReferencesEditor, ResearchEditor } from "@/components/student/ResearchEditors";
import { useStudentFile } from "@/components/student/student-context";
import { ToolShell } from "@/components/student/ToolShell";
import { ensureStudentAccount } from "@/lib/academic-access";
import { STUDENT_TOOLS } from "@/lib/student/works";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/graduation/$tool")({
  beforeLoad: ensureStudentAccount,
  component: ToolPage,
});

function ToolPage() {
  const { tool } = Route.useParams();
  const { file, setWork } = useStudentFile();
  const { works } = file;
  const known = STUDENT_TOOLS.find((t) => t === tool);
  if (!known) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <p>{tr("هذه الأداة غير موجودة.")}</p>
        <Link to="/dashboard/graduation" className="font-semibold text-primary underline">
          {tr("عد إلى مسار التخرج")}
        </Link>
      </div>
    );
  }
  return (
    <ToolShell key={known} tool={known}>
      {known === "research" && (
        <ResearchEditor content={works.research} onChange={(c) => setWork("research", c)} />
      )}
      {known === "references" && (
        <ReferencesEditor content={works.references} onChange={(c) => setWork("references", c)} />
      )}
      {known === "innovation" && (
        <InnovationEditor content={works.innovation} onChange={(c) => setWork("innovation", c)} />
      )}
      {known === "prototype" && (
        <PrototypeEditor content={works.prototype} onChange={(c) => setWork("prototype", c)} />
      )}
      {known === "patent" && (
        <PatentEditor content={works.patent} onChange={(c) => setWork("patent", c)} />
      )}
      {known === "defense" && (
        <DefenseEditor content={works.defense} onChange={(c) => setWork("defense", c)} />
      )}
    </ToolShell>
  );
}
