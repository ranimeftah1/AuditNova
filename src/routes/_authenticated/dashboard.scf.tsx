import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Loader2, RefreshCw } from "lucide-react";
import { AccountsTab } from "@/components/books/AccountsTab";
import { AssetsTab } from "@/components/books/AssetsTab";
import { AuditTab } from "@/components/books/AuditTab";
import { BalanceTab } from "@/components/books/BalanceTab";
import { ClosingTab } from "@/components/books/ClosingTab";
import { exportBooks } from "@/components/books/export-books";
import { JournalTab } from "@/components/books/JournalTab";
import { LedgerTab } from "@/components/books/LedgerTab";
import { StatementsTab } from "@/components/books/StatementsTab";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOwnerArg } from "@/lib/acting-client";
import { readBooks } from "@/lib/books.functions";
import { useCompany } from "@/lib/use-company";
import { fmtMonth } from "@/lib/format-time";
import { generateEntriesFromData, initScfAccounts } from "@/lib/tax.functions";
import { useTrainingStart } from "@/lib/student/use-training-start";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/_authenticated/dashboard/scf")({
  head: () => ({
    meta: [{ title: tr("المحاسبة SCF — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: ScfPage,
});

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function ScfPage() {
  const qc = useQueryClient();
  const ownerArg = useOwnerArg();
  const thisYear = new Date().getFullYear();
  // In January the books at work are those of the year that has just ended.
  const [year, setYear] = useState(new Date().getMonth() === 0 ? thisYear - 1 : thisYear);
  const [month, setMonth] = useState(0);
  useTrainingStart((y) => setYear(y));
  const readFn = useTypedServerFn(readBooks);
  const initFn = useTypedServerFn(initScfAccounts);
  const generateFn = useTypedServerFn(generateEntriesFromData);
  const owner = ownerArg.ownerId ?? "me";

  const { data: books, error } = useQuery({
    queryKey: ["scf-books", owner, year, month],
    queryFn: () => readFn({ year, month, ...ownerArg }),
  });
  const company = useCompany();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["scf-books"] });
    void qc.invalidateQueries({ queryKey: ["closing-check"] });
  };

  const init = useMutation({ mutationFn: () => initFn(ownerArg), onSuccess: refresh });
  // Once per file: a failed start must not ask again on every reading.
  const started = useRef<string | null>(null);
  const { mutate: start } = init;
  useEffect(() => {
    if (!books || books.accounts.length > 0 || started.current === owner) return;
    started.current = owner;
    start();
  }, [books, owner, start]);

  const generate = useMutation({
    mutationFn: () => generateFn(ownerArg),
    onSuccess: (d) => {
      toast.success(
        tr("كُتبت قيود {{v0}} فاتورة و{{v1}} شهر أجور و{{v2}} تصريح G50", {
          v0: d.invoices,
          v1: d.payrollMonths,
          v2: d.declarations,
        }),
      );
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const save = useMutation({
    mutationFn: () => exportBooks(books!, company?.legal_name ?? ""),
    onError: () => toast.error(tr("لم يُنشأ الملف. حاول مرة أخرى.")),
  });

  const tabs = [
    ["journal", tr("اليومية")],
    ["ledger", tr("دفتر الأستاذ")],
    ["balance", tr("ميزان المراجعة")],
    ["statements", tr("النتيجة والميزانية")],
    ["closing", tr("إقفال الشهر")],
    ["assets", tr("التثبيتات")],
    ["audit", tr("ملف المراقبة")],
    ["accounts", tr("الحسابات")],
  ] as const;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{tr("المحاسبة SCF")}</h1>
          <p className="text-muted-foreground">
            {tr("الفواتير والدفعات والأجور وتصاريح G50 تُسجَّل هنا وحدها.")}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-28 space-y-1.5">
            <Label htmlFor="books-year">{tr("السنة")}</Label>
            <Select value={String(year)} onValueChange={(v) => v && setYear(Number(v))}>
              <SelectTrigger id="books-year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[0, 1, 2, 3, 4].map((n) => (
                  <SelectItem key={n} value={String(thisYear - n)}>
                    {thisYear - n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-44 space-y-1.5">
            <Label htmlFor="books-month">{tr("الفترة")}</Label>
            <Select value={String(month)} onValueChange={(v) => v && setMonth(Number(v))}>
              <SelectTrigger id="books-month">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">{tr("السنة كاملة")}</SelectItem>
                {MONTHS.map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {fmtMonth(year, m)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            disabled={!books?.entries.length || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <FileSpreadsheet aria-hidden />
            )}
            {tr("صدّر الدفاتر (Excel)")}
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-destructive">
          {tr((error as Error).message)}
        </p>
      )}
      {!books && !error && <Skeleton className="h-96 w-full rounded-xl" />}
      {books && (
        <Tabs defaultValue="journal">
          <TabsList className="h-auto flex-wrap justify-start">
            {tabs.map(([id, name]) => (
              <TabsTrigger key={id} value={id}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="journal" className="mt-4 space-y-6">
            <JournalTab books={books} refresh={refresh} />
            <div className="flex flex-wrap items-center gap-3 border-t pt-4 text-sm text-muted-foreground">
              <span>{tr("فاتورة أو كشف قديم لا يظهر قيده؟")}</span>
              <Button
                size="sm"
                variant="outline"
                disabled={generate.isPending}
                onClick={() => generate.mutate()}
              >
                {generate.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <RefreshCw aria-hidden />
                )}
                {tr("أعد كتابة القيود الآلية")}
              </Button>
            </div>
          </TabsContent>
          <TabsContent value="ledger" className="mt-4">
            <LedgerTab books={books} />
          </TabsContent>
          <TabsContent value="balance" className="mt-4">
            <BalanceTab books={books} />
          </TabsContent>
          <TabsContent value="statements" className="mt-4">
            <StatementsTab books={books} />
          </TabsContent>
          <TabsContent value="closing" className="mt-4">
            <ClosingTab books={books} refresh={refresh} />
          </TabsContent>
          <TabsContent value="assets" className="mt-4">
            <AssetsTab year={year} refresh={refresh} />
          </TabsContent>
          <TabsContent value="audit" className="mt-4">
            <AuditTab books={books} year={year} />
          </TabsContent>
          <TabsContent value="accounts" className="mt-4">
            <AccountsTab books={books} refresh={refresh} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
