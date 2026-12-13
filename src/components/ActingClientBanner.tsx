import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, History, LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { setActingClient, useActingClient } from "@/lib/acting-client";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listActivity } from "@/lib/client-access.functions";
import { ActivityList } from "@/components/ActivityList";
import { tr } from "@/lib/tr";

/** Shown to an accountant while they work on a client's file. */
export function ActingClientBanner({ enabled }: { enabled: boolean }) {
  const acting = useActingClient();
  const [logOpen, setLogOpen] = useState(false);
  const activityFn = useTypedServerFn(listActivity);
  const activity = useQuery({
    queryKey: ["activity", acting?.id ?? "none"],
    queryFn: () => activityFn({ ownerId: acting!.id }),
    enabled: Boolean(enabled && acting && logOpen),
  });
  if (!enabled || !acting) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary px-4 py-2 text-sm text-primary-foreground">
      <span className="flex items-center gap-2">
        <Building2 className="h-4 w-4 shrink-0" />
        {tr("تعمل الآن على ملف: {{name}}", { name: acting.name })}
      </span>
      <span className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" className="h-7" onClick={() => setLogOpen(true)}>
          <History className="me-1 h-3.5 w-3.5" />
          {tr("سجل التغييرات")}
        </Button>
        <Button
          asChild
          size="sm"
          variant="secondary"
          className="h-7"
          onClick={() => setActingClient(null)}
        >
          <Link to="/dashboard/clients">
            <LogOut className="me-1 h-3.5 w-3.5" />
            {tr("العودة إلى حسابي")}
          </Link>
        </Button>
      </span>
      <Sheet open={logOpen} onOpenChange={setLogOpen}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{tr("سجل التغييرات على ملف {{name}}", { name: acting.name })}</SheetTitle>
            <SheetDescription>
              {tr("كل إضافة أو تعديل على التصاريح والفواتير والأجور والقيود، باسم صاحبها.")}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <ActivityList items={activity.data} loading={activity.isLoading} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
