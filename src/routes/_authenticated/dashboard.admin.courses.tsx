import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { adminListCourses, adminSetCoursePublished } from "@/lib/admin.functions";
import { formatDate } from "@/lib/admin-labels";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/courses")({
  component: AdminCourses,
});

function AdminCourses() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(adminListCourses);
  const publishFn = useTypedServerFn(adminSetCoursePublished);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-courses"],
    queryFn: () => listFn(),
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; published: boolean }) => publishFn(v),
    onSuccess: (_, v) => {
      toast.success(v.published ? tr("تم نشر الدورة") : tr("تم إخفاء الدورة"));
      qc.invalidateQueries({ queryKey: ["admin-courses"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {tr("كل الدورات في المنصة. الدورة المخفية لا تظهر للطلبة، لكنها تبقى عند أستاذها.")}
      </p>
      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">{tr("الدورة")}</TableHead>
                <TableHead className="text-start">{tr("الأستاذ")}</TableHead>
                <TableHead className="text-start">{tr("التخصص")}</TableHead>
                <TableHead className="text-start">{tr("المسجلون")}</TableHead>
                <TableHead className="text-start">{tr("التاريخ")}</TableHead>
                <TableHead className="text-start">{tr("منشورة")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {tr("جارٍ التحميل…")}
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && (data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {tr("لا توجد دورات بعد")}
                  </TableCell>
                </TableRow>
              )}
              {(data ?? []).map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link
                      to="/dashboard/courses/$slug"
                      params={{ slug: c.slug }}
                      className="font-medium hover:underline inline-flex items-center gap-1"
                    >
                      {c.title} <ExternalLink className="h-3 w-3" />
                    </Link>
                  </TableCell>
                  <TableCell>{c.instructor}</TableCell>
                  <TableCell>{c.category ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{c.enrollments}</TableCell>
                  <TableCell className="text-sm">{formatDate(c.created_at)}</TableCell>
                  <TableCell>
                    <Switch
                      checked={c.is_published}
                      disabled={toggle.isPending}
                      onCheckedChange={(published) => toggle.mutate({ id: c.id, published })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
