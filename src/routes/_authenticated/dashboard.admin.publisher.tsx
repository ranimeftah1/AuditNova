import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileCheck2, Loader2, Printer } from "lucide-react";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type { Publisher } from "@/lib/audit-file";
import { adminReadPublisher, adminSavePublisher } from "@/lib/audit-file.functions";
import { loadSupabase } from "@/lib/session";
import { printCommitment } from "@/lib/tax/export-commitment";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/publisher")({
  component: AdminPublisher,
});

const EMPTY: Publisher = {
  name: "",
  identity: "",
  address: "",
  contact: "",
  signedOn: "",
  file: "",
};
const MAX = 5 * 1024 * 1024;

function AdminPublisher() {
  const readFn = useTypedServerFn(adminReadPublisher);
  const { data, error } = useQuery({ queryKey: ["admin-publisher"], queryFn: () => readFn() });
  if (error) return <p className="text-sm text-destructive">{tr((error as Error).message)}</p>;
  if (data === undefined) return <Skeleton className="h-64" />;
  return <PublisherForm start={data ?? EMPTY} />;
}

/** Who answers for the software, and the signed commitment every member can download. */
function PublisherForm({ start }: { start: Publisher }) {
  const qc = useQueryClient();
  const saveFn = useTypedServerFn(adminSavePublisher);
  const [p, setP] = useState(start);
  const [paper, setPaper] = useState<File | null>(null);
  const [asked, setAsked] = useState(false);
  const patch = (x: Partial<Publisher>) => setP((o) => ({ ...o, ...x }));
  const errors = {
    name: p.name.trim().length < 3 && tr("اكتب الاسم الكامل أو اسم المؤسسة."),
    signed: Boolean(paper || p.file) && !p.signedOn && tr("اكتب تاريخ توقيع التعهد."),
  };
  const save = useMutation({
    mutationFn: async () => {
      let file = p.file;
      if (paper) {
        if (paper.size > MAX) throw new Error("حجم الملف أكبر من 5 ميغابايت.");
        file = `commitment-${crypto.randomUUID()}.pdf`;
        const db = await loadSupabase();
        const { error } = await db.storage
          .from("platform")
          .upload(file, paper, { contentType: "application/pdf" });
        if (error) throw new Error("لم يُرفع الملف. تأكد أنه PDF وأعد المحاولة.");
      }
      await saveFn({ ...p, file });
      return file;
    },
    onSuccess: (file) => {
      patch({ file });
      setPaper(null);
      toast.success(tr("حُفظت بيانات الناشر"));
      void qc.invalidateQueries({ queryKey: ["admin-publisher"] });
      void qc.invalidateQueries({ queryKey: ["scf-books", "audit"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const text = (key: keyof Publisher, label: string, help?: string) => (
    <Field
      id={`pub-${key}`}
      label={label}
      help={help}
      error={key === "name" && asked && errors.name}
    >
      <Input
        id={`pub-${key}`}
        dir="auto"
        maxLength={300}
        aria-invalid={key === "name" && asked && Boolean(errors.name)}
        value={p[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </Field>
  );
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        if (!Object.values(errors).some(Boolean)) save.mutate();
      }}
      className="max-w-3xl space-y-6"
    >
      <div>
        <h2 className="text-lg font-bold">{tr("الناشر والتعهد")}</h2>
        <p className="text-muted-foreground">
          {tr(
            "ابتداءً من سنة 2027 يطلب المفتش من كل مؤسسة تمسك محاسبتها ببرنامج تعهداً موقّعاً من ناشره (CPF 20 ter). اكتب من ينشر المنصة، ثم اطبع المشروع، واعرضه على محامٍ أو خبير محاسب قبل التوقيع.",
          )}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("name", tr("الاسم الكامل أو اسم المؤسسة"))}
        {text(
          "identity",
          tr("الهوية القانونية"),
          tr("رقم بطاقة المقاول الذاتي أو السجل التجاري، وNIF."),
        )}
        {text("address", tr("العنوان الكامل"))}
        {text("contact", tr("الهاتف أو البريد"))}
      </div>
      <Button type="button" variant="outline" onClick={() => printCommitment(p)}>
        <Printer aria-hidden /> {tr("اطبع مشروع التعهد")}
      </Button>
      <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
        <Field
          id="pub-file"
          label={tr("التعهد الموقّع (PDF)")}
          help={
            p.file
              ? tr("يوجد تعهد موقّع يراه الأعضاء. اختر ملفاً آخر لتعويضه.")
              : tr("بعد الحفظ يستطيع كل عضو فتحه من «ملف المراقبة» في المحاسبة.")
          }
        >
          <Input
            id="pub-file"
            type="file"
            accept="application/pdf"
            onChange={(e) => setPaper(e.target.files?.[0] ?? null)}
          />
        </Field>
        <Field id="pub-date" label={tr("تاريخ التوقيع")} error={asked && errors.signed}>
          <Input
            id="pub-date"
            type="date"
            aria-invalid={asked && Boolean(errors.signed)}
            value={p.signedOn}
            onChange={(e) => patch({ signedOn: e.target.value })}
          />
        </Field>
      </div>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <FileCheck2 aria-hidden />
        )}
        {tr("احفظ بيانات الناشر")}
      </Button>
    </form>
  );
}
