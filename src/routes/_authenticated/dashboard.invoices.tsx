import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { emptyLine, InvoiceEditor } from "@/components/invoices/InvoiceEditor";
import { InvoiceList, Owed } from "@/components/invoices/InvoiceList";
import {
  isSale,
  partyOf,
  todayIso,
  viewsOf,
  type InvoiceForm,
  type InvoiceView,
} from "@/components/invoices/model";
import {
  PaperNotes,
  PaperProgress,
  PaperView,
  ReadPaperButton,
  usePapers,
} from "@/components/invoices/PaperReader";
import { PaymentDialog } from "@/components/invoices/PaymentDialog";
import { ReminderDialog } from "@/components/invoices/ReminderDialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import { useCompany } from "@/lib/use-company";
import { getMockInvoiceData, listInvoices } from "@/lib/tax.functions";
import type { InvoiceLineInput } from "@/lib/tax/calculations";
import type { InvoiceNature } from "@/lib/tax/constants";
import type { PaymentMethod } from "@/lib/tax/invoicing";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/invoices")({
  head: () => ({
    meta: [{ title: tr("الفواتير — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: InvoicesPage,
});

const blank = (number: string): InvoiceForm => ({
  invoice_type: "sale",
  nature: "goods",
  invoice_number: number,
  invoice_date: todayIso(),
  due_date: "",
  payment_method: "",
  party_name: "",
  party_nif: "",
  party_rc: "",
  party_nis: "",
  party_address: "",
  lines: [emptyLine()],
});

const formOf = ({ invoice: i, corrects }: InvoiceView): InvoiceForm => {
  const sale = isSale(i);
  return {
    id: i.id,
    ...(i.credit_of ? { credit_of: i.credit_of, corrects: corrects?.invoice_number ?? "" } : {}),
    invoice_type: sale ? "sale" : "purchase",
    nature: i.nature as InvoiceNature,
    invoice_number: i.invoice_number,
    invoice_date: i.invoice_date,
    due_date: i.due_date ?? "",
    payment_method: (i.payment_method as PaymentMethod | null) ?? "",
    party_name: sale ? i.buyer_name : i.seller_name,
    party_nif: (sale ? i.buyer_nif : i.seller_nif) ?? "",
    party_rc: (sale ? i.buyer_rc : i.seller_rc) ?? "",
    party_nis: (sale ? i.buyer_nis : i.seller_nis) ?? "",
    party_address: (sale ? i.buyer_address : i.seller_address) ?? "",
    lines: (i.lines as InvoiceLineInput[] | null) ?? [emptyLine()],
  };
};

/** A credit note starts as a copy of its invoice: what stays valid is removed from it. */
const creditOf = (v: InvoiceView, number: string): InvoiceForm => ({
  ...formOf(v),
  id: undefined,
  credit_of: v.invoice.id,
  corrects: v.invoice.invoice_number,
  // A supplier gives his own number to the credit note he sends.
  invoice_number: isSale(v.invoice) ? number : "",
  invoice_date: todayIso(),
  due_date: "",
  payment_method: "",
});

function InvoicesPage() {
  const qc = useQueryClient();
  const ownerArg = useOwnerArg();
  const owner = ownerArg.ownerId ?? "me";
  const listFn = useTypedServerFn(listInvoices);
  const exampleFn = useTypedServerFn(getMockInvoiceData);
  const { data, error } = useQuery({
    queryKey: ["tax-invoices", owner],
    queryFn: () => listFn(ownerArg),
  });
  const company = useCompany();
  const [form, setForm] = useState<InvoiceForm | null>(null);
  const [paying, setPaying] = useState<InvoiceView | null>(null);
  const [reminding, setReminding] = useState<InvoiceView | null>(null);

  const refresh = () => {
    for (const key of [
      "tax-invoices",
      "g50-month",
      "scf-books",
      "closing-check",
      "dashboard-stats",
    ]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  };
  const open = (f: InvoiceForm) => {
    setForm(f);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const example = useMutation({
    mutationFn: () => exampleFn(),
    onSuccess: ({ mock }) =>
      open({
        ...blank(data?.nextNumber ?? ""),
        party_name: mock.buyer_name,
        party_nif: mock.buyer_nif,
        party_address: mock.buyer_address,
        payment_method: "transfer",
        lines: mock.lines,
      }),
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const papers = usePapers({
    company,
    nextNumber: data?.nextNumber ?? "",
    known: (data?.invoices ?? []).map((i) => ({
      type: i.invoice_type,
      number: i.invoice_number,
      party: partyOf(i),
      nif: isSale(i) ? i.buyer_nif : i.seller_nif,
    })),
    open,
  });
  const closeForm = () => {
    setForm(null);
    if (papers.active) papers.next();
  };
  const views = data ? viewsOf(data.invoices, data.payments, todayIso()) : [];

  return (
    <div className={cn("mx-auto space-y-6 p-4 md:p-6", papers.paper ? "max-w-7xl" : "max-w-6xl")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr("الفواتير")}</h1>
          <p className="text-muted-foreground">
            {tr("بيع وشراء، ومن دفع ومن تأخر. كل فاتورة تكتب قيدها وتدخل في G50 شهرها.")}
          </p>
        </div>
        {!form && !papers.active && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!data || example.isPending}
              onClick={() => example.mutate()}
            >
              {tr("جرّب بمثال")}
            </Button>
            {data?.readsPictures && (
              <ReadPaperButton disabled={company === undefined} start={papers.start} />
            )}
            <Button disabled={!data} onClick={() => open(blank(data?.nextNumber ?? ""))}>
              <Plus aria-hidden /> {tr("فاتورة جديدة")}
            </Button>
          </div>
        )}
      </div>
      <PaperProgress papers={papers} />
      {form && papers.paper && <PaperNotes papers={papers} form={papers.paper.form} />}
      {form && (
        <div
          className={
            papers.paper ? "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]" : undefined
          }
        >
          {papers.paper && (
            <div className="xl:sticky xl:top-20 xl:order-last">
              <PaperView pages={papers.paper.pages} />
            </div>
          )}
          <InvoiceEditor
            key={
              papers.active
                ? `paper-${papers.at}`
                : (form.id ?? form.credit_of ?? form.invoice_number)
            }
            start={form}
            company={company}
            paper={papers.paper?.totals}
            close={closeForm}
            saved={() => {
              refresh();
              closeForm();
            }}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {tr((error as Error).message)}
        </p>
      )}
      {!data && !error && <Skeleton className="h-80 w-full rounded-xl" />}
      {data && (
        <>
          <Owed views={views} />
          <InvoiceList
            views={views}
            company={company}
            onEdit={(v) => open(formOf(v))}
            onPay={setPaying}
            onRemind={setReminding}
            onCredit={(v) => open(creditOf(v, data.nextCredit))}
            changed={refresh}
          />
          {data.invoices.length >= 500 && (
            <p className="text-sm text-muted-foreground">
              {tr("تظهر آخر 500 فاتورة. الأقدم منها في المحاسبة، حسب السنة.")}
            </p>
          )}
        </>
      )}
      {paying && <PaymentDialog view={paying} close={() => setPaying(null)} changed={refresh} />}
      {reminding && (
        <ReminderDialog view={reminding} company={company} close={() => setReminding(null)} />
      )}
    </div>
  );
}
