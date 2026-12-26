import { useState } from "react";
import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { PathHub } from "@/components/student/PathHub";
import { PathPicker } from "@/components/student/PathPicker";
import { StudentProvider, useStudentFile } from "@/components/student/student-context";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ensureStudentAccount } from "@/lib/academic-access";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/graduation")({
  beforeLoad: ensureStudentAccount,
  head: () => ({
    meta: [{ title: tr("مسار التخرج — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: GraduationLayout,
});

function GraduationLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") });
  return (
    <StudentProvider
      loading={
        <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      }
      failed={(retry) => (
        <div role="alert" className="mx-auto max-w-xl space-y-3 p-6">
          <p>{tr("تعذّر فتح ملفك. تأكد من الاتصال ثم حاول مرة أخرى.")}</p>
          <Button onClick={retry}>{tr("حاول مرة أخرى")}</Button>
        </div>
      )}
    >
      {path === "/dashboard/graduation" ? <Graduation /> : <Outlet />}
    </StudentProvider>
  );
}

function Graduation() {
  const { file, setJourney } = useStudentFile();
  const [changing, setChanging] = useState(false);
  const { path } = file.journey;
  if (!path || changing) {
    return (
      <PathPicker
        current={path}
        onBack={path ? () => setChanging(false) : undefined}
        onPick={(p) => {
          setJourney({ path: p });
          setChanging(false);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }
  return <PathHub onChange={() => setChanging(true)} />;
}
