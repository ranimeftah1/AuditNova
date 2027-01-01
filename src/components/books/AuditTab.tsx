import { useState } from "react";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  CircleAlert,
  Download,
  FileCheck2,
  Loader2,
  Printer,
  ShieldCheck,
} from "lucide-react";
import { PHRASES } from "@/components/ActivityList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import { CONDITIONS, entriesFile, fingerprint, type EntriesFile } from "@/lib/audit-file";
import { readAuditFile, readChanges, readEntriesPage } from "@/lib/audit-file.functions";
import type { BookEntry, Books } from "@/lib/books.functions";
import { dz } from "@/lib/dz";
import { fmtDate, fmtDateTime, fmtMonth } from "@/lib/format-time";
import { printAuditSheet } from "@/lib/tax/export-audit-sheet";
import { accountNames } from "@/lib/tax/scf-chart";
import { useCompany } from "@/lib/use-company";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

const monthName = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return fmtMonth(y, m);
};

/** What a tax inspector asks of books kept on software, ready before he asks. */
export function AuditTab({ books, year }: { books: Books; year: number }) {
  const ownerArg = useOwnerArg();
  const owner = ownerArg.ownerId ?? "me";
  const company = useCompany();
  const readFn = useTypedServerFn(readAuditFile);
  const pageFn = useTypedServerFn(readEntriesPage);
  const [made, setMade] = useState<(EntriesFile & { hash: string; year: number }) | null>(null);
  const { data, error } = useQuery({
    queryKey: ["scf-books", "audit", owner],
    queryFn: () => readFn(ownerArg),
  });
  const file = useMutation({
    mutationFn: async () => {
      const all: BookEntry[] = [];
      for (;;) {
        const page = await pageFn({ year, from: all.length, ...ownerArg });
        all.push(...page);
        if (page.length < 1000) break;
      }
      if (!all.length) throw new Error("لا قيود في هذه السنة.");
      const f = entriesFile(
        all,
        accountNames(books.accounts),
        new Map(books.closings.map((c) => [c.key, c.closedAt])),
      );
      return { ...f, hash: await fingerprint(f.text), year };
    },
    onSuccess: (f) => {
      setMade(f);
      const url = URL.createObjectURL(new Blob([f.text], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Ecritures_comptables_${year}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  if (error) return <p className="text-destructive">{tr((error as Error).message)}</p>;
  if (!data) return <Skeleton className="h-96 w-full rounded-xl" />;
  const broken = data.seals.filter((s) => !s.intact);
  const mine = made?.year === year ? made : null;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-lg font-bold">
              {tr("نسخة القيود الرقمية لسنة {{v0}}", { v0: year })}
            </h2>
            <p className="text-muted-foreground">
              {tr(
                "ابتداءً من سنة 2027، من يمسك محاسبته ببرنامج يسلّم المفتش نسخة رقمية من القيود في أول زيارة، وتعهد ناشر البرنامج (CPF 20 ter).",
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={file.isPending} onClick={() => file.mutate()}>
              {file.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Download aria-hidden />
              )}
              {tr("حمّل ملف القيود (CSV)")}
            </Button>
            {mine && (
              <Button
                variant="outline"
                onClick={() => printAuditSheet({ company, year, file: mine, audit: data })}
              >
                <Printer aria-hidden /> {tr("اطبع بطاقة الملف")}
              </Button>
            )}
          </div>
          {mine && (
            <div className="space-y-1 rounded-lg bg-muted/60 p-3 text-sm">
              <p>
                {tr("عدد القيود {{v0}}. مجموع المدين {{v1}} دج، ومجموع الدائن {{v2}} دج.", {
                  v0: mine.entries,
                  v1: dz(mine.debit),
                  v2: dz(mine.credit),
                })}
              </p>
              <p className="break-all">
                {tr("بصمة الملف (SHA-256):")} <bdi dir="ltr">{mine.hash}</bdi>
              </p>
              <p className="text-muted-foreground">
                {tr("إذا تغيّر حرف واحد في الملف تغيّرت بصمته. احفظها مع البطاقة المطبوعة.")}
              </p>
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            {tr(
              "لم تنشر الإدارة بعد نموذجاً رسمياً لهذا الملف. كل سطر فيه حركة واحدة: الرقم واليومية والتاريخ والوثيقة والحساب والمبلغ.",
            )}
          </p>
        </section>
        <Changes owner={owner} />
      </div>
      <div className="space-y-6">
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-lg font-bold">{tr("سلامة الدفاتر")}</h2>
          {data.seals.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {tr("لا شهر مقفل بعد. عند إقفال شهر تُختم قيوده ببصمة تكشف أي تغيير لاحق.")}
            </p>
          ) : (
            <State ok={!broken.length}>
              {broken.length
                ? tr("قيود {{v0}} لا تطابق ختمها. راسل إدارة المنصة.", {
                    v0: broken.map((s) => monthName(s.key)).join(" / "),
                  })
                : tr("كل الأشهر المقفلة تطابق أختامها ({{v0}}).", { v0: data.seals.length })}
            </State>
          )}
          <State ok={!data.log.brokenAt}>
            {data.log.brokenAt
              ? tr("سجل التغييرات لا يتطابق ابتداءً من {{v0}}. راسل إدارة المنصة.", {
                  v0: fmtDateTime(data.log.brokenAt),
                })
              : tr("سجل التغييرات متصل، لم يُحذف منه سطر ({{v0}}).", { v0: data.log.lines })}
          </State>
          {data.seals.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-primary">
                {tr("أختام الأشهر")}
              </summary>
              <ul className="mt-2 space-y-2">
                {[...data.seals].reverse().map((s) => (
                  <li key={s.key}>
                    {monthName(s.key)}
                    <bdi dir="ltr" className="block break-all text-xs text-muted-foreground">
                      {s.seal}
                    </bdi>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="text-lg font-bold">{tr("تعهد ناشر البرنامج")}</h2>
          {data.commitment && data.publisher ? (
            <>
              <p className="text-sm">
                {tr("وقّعه {{v0}} في {{v1}}.", {
                  v0: data.publisher.name,
                  v1: fmtDate(data.publisher.signedOn),
                })}
              </p>
              <Button asChild variant="outline" size="sm">
                <a href={data.commitment} target="_blank" rel="noreferrer">
                  <FileCheck2 aria-hidden /> {tr("افتح التعهد الموقّع")}
                </a>
              </Button>
            </>
          ) : (
            <p className="text-sm">
              {tr(
                "لم يُوقّع بعد. ننتظر النموذج الذي تحدده وزارة المالية، ونضعه هنا يوم يُوقّع. إلى ذلك الحين اسأل محاسبك أين تُمسك دفاترك الرسمية.",
              )}
            </p>
          )}
          <dl className="space-y-3 border-t pt-3 text-sm">
            {CONDITIONS.map((c) => (
              <div key={c.fr}>
                <dt className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                  {tr(c.ar)} <bdi className="font-normal text-muted-foreground">{c.fr}</bdi>
                </dt>
                <dd className="mt-0.5 text-muted-foreground">{tr(c.how)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function State({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <p className="flex gap-2 text-sm">
      {ok ? (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
      ) : (
        <CircleAlert className="h-5 w-5 shrink-0 text-destructive" aria-hidden />
      )}
      <span>{children}</span>
    </p>
  );
}

/** Fields of the tables, as the forms call them. The others keep their own name. */
const FIELDS: Record<string, string> = {
  invoice_number: "رقم الفاتورة",
  invoice_date: "تاريخ الفاتورة",
  due_date: "أجل الدفع",
  payment_method: "طريقة الدفع",
  nature: "طبيعة العملية",
  seller_name: "البائع",
  buyer_name: "الزبون",
  lines: "الأسطر",
  gross_salary: "الأجر الخام",
  employee_name: "الاسم",
  amount_dzd: "المبلغ",
  paid_on: "تاريخ الدفع",
  entry_date: "التاريخ",
  description: "الوصف",
  reference: "المرجع",
  status: "الحالة",
  cost_dzd: "ثمن الشراء",
  years: "مدة الاستعمال بالسنوات",
  in_service: "تاريخ بداية الاستعمال",
  legal_name: "الاسم القانوني",
  legal_form: "الشكل القانوني",
  tax_regime: "النظام الجبائي",
  capital_dzd: "رأس المال",
  address: "العنوان الكامل",
  seal: "الختم",
};

/** Who changed what, with the value before and after. */
function Changes({ owner }: { owner: string }) {
  const ownerArg = useOwnerArg();
  const readFn = useTypedServerFn(readChanges);
  const q = useInfiniteQuery({
    queryKey: ["scf-books", "changes", owner],
    queryFn: ({ pageParam }) => readFn({ before: pageParam, ...ownerArg }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.more ? last.items.at(-1)?.created_at : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <section className="space-y-3 rounded-xl border bg-card p-5">
      <div>
        <h2 className="text-lg font-bold">{tr("سجل التغييرات")}</h2>
        <p className="text-muted-foreground">
          {tr("كل إضافة أو تعديل أو حذف في الملف، بصاحبه ووقته. لا يُمحى منه سطر دون أن يظهر.")}
        </p>
      </div>
      {q.isLoading && <Skeleton className="h-40" />}
      {q.isSuccess && !items.length && (
        <p className="text-sm text-muted-foreground">{tr("لا تغيير مسجل بعد.")}</p>
      )}
      <ol className="divide-y">
        {items.map((a) => (
          <li key={a.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p>
                <span className="font-medium">{a.isMe ? tr("أنت") : <bdi>{a.actor}</bdi>}</span>{" "}
                {tr(PHRASES[`${a.action}:${a.entity}`] ?? "غيّر الملف")}
                {a.summary && (
                  <span className="text-muted-foreground">
                    : <bdi>{a.summary}</bdi>
                  </span>
                )}
              </p>
              <time className="text-xs text-muted-foreground tabular-nums">
                {fmtDateTime(a.created_at)}
              </time>
            </div>
            {a.changes.length > 0 && a.action !== "delete" && (
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {a.changes.map((c) => (
                  <li key={c.field} className="break-words">
                    {FIELDS[c.field] ? tr(FIELDS[c.field]) : <bdi>{c.field}</bdi>}:{" "}
                    <del>
                      <bdi>{c.was || "—"}</bdi>
                    </del>{" "}
                    <ins className="text-foreground no-underline">
                      <bdi>{c.now || "—"}</bdi>
                    </ins>
                  </li>
                ))}
              </ul>
            )}
            {a.action === "delete" && a.changes.length > 0 && (
              <details className="mt-1 text-muted-foreground">
                <summary className="cursor-pointer">{tr("ما حُذف")}</summary>
                <ul className="mt-1 space-y-0.5">
                  {a.changes.map((c) => (
                    <li key={c.field} className="break-words">
                      {FIELDS[c.field] ? tr(FIELDS[c.field]) : <bdi>{c.field}</bdi>}:{" "}
                      <bdi>{c.was}</bdi>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ol>
      {q.hasNextPage && (
        <Button
          size="sm"
          variant="outline"
          disabled={q.isFetchingNextPage}
          onClick={() => q.fetchNextPage()}
        >
          {q.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />}
          {tr("الأقدم")}
        </Button>
      )}
    </section>
  );
}
