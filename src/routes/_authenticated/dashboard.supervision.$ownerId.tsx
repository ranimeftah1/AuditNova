import { lazy, Suspense } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSupervisedFile } from "@/lib/supervision.functions";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

// The page that lays out the whole file is only for supervisors: loaded on demand.
const SupervisedFile = lazy(() => import("@/components/student/SupervisedFile"));

export const Route = createFileRoute("/_authenticated/dashboard/supervision/$ownerId")({
  component: SupervisedPage,
});

function SupervisedPage() {
  const { ownerId } = Route.useParams();
  const fileFn = useTypedServerFn(getSupervisedFile);
  const { data, error, refetch } = useQuery({
    queryKey: ["supervised", ownerId],
    queryFn: () => fileFn({ ownerId }),
    retry: 1,
  });
  const waiting = <Skeleton className="h-96 w-full rounded-2xl" />;
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <Button asChild variant="ghost" size="sm" className="-ms-2">
        <Link to="/dashboard/supervision">
          <ArrowRight className="me-1 h-4 w-4 ltr:rotate-180" /> {tr("كل المذكرات")}
        </Link>
      </Button>
      {error ? (
        <div role="alert" className="space-y-3">
          <p>{tr((error as Error).message)}</p>
          <Button onClick={() => void refetch()}>{tr("حاول مرة أخرى")}</Button>
        </div>
      ) : !data ? (
        waiting
      ) : (
        <Suspense fallback={waiting}>
          <SupervisedFile file={data} ownerId={ownerId} />
        </Suspense>
      )}
    </div>
  );
}
