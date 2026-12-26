import { createFileRoute } from "@tanstack/react-router";
import { ClientsAgenda } from "@/components/deadlines/ClientsAgenda";
import { CompanyAgenda } from "@/components/deadlines/CompanyAgenda";
import { useActingClient } from "@/lib/acting-client";
import { getAccount } from "@/lib/session";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/deadlines")({
  head: () => ({
    meta: [{ title: tr("الآجال — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  loader: async () => ({
    professional: (await getAccount())?.profile?.account_type === "professional",
  }),
  component: DeadlinesPage,
});

function DeadlinesPage() {
  const { professional } = Route.useLoaderData();
  const acting = useActingClient();
  const board = professional && !acting;
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold">{board ? tr("آجال الزبائن") : tr("الآجال")}</h1>
        <p className="text-muted-foreground">
          {board
            ? tr("كل ملفاتك في قائمة واحدة، والأقرب أولاً.")
            : tr("ما يجب التصريح به ودفعه، ومتى، حسب بطاقة المؤسسة.")}
        </p>
      </div>
      {board ? <ClientsAgenda /> : <CompanyAgenda />}
    </div>
  );
}
