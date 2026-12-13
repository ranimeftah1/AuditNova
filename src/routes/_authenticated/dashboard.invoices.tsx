import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EntryLines } from "@/components/EntryLines";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { getCompany } from "@/lib/enterprise.functions";
import {
  deleteInvoice,
  getMockInvoiceData,
  listInvoices,
  upsertInvoice,
} from "@/lib/tax.functions";
import { calcInvoiceTotals, type InvoiceLineInput } from "@/lib/tax/calculations";
import { buildInvoiceEntry } from "@/lib/tax/journal";
import type { InvoiceNature } from "@/lib/tax/constants";
import { exportInvoiceExcel, exportInvoicePdf } from "@/lib/tax/export-invoice-pdf";
import { useOwnerArg } from "@/lib/acting-client";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/invoices")({
  head: () => ({
    meta: [{ title: "Factures — AuditNova" }, { name: "robots", content: "noindex" }],
  }),
  component: InvoicesPage,
});

const fmt = (n: number) =>
  new Intl.NumberFormat("ar-DZ", {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(n);

type InvoiceType = "sale" | "purchase";

/** Nature choices by direction, with the SCF account each one writes to. */
const NATURES: Record<InvoiceType, { value: InvoiceNature; label: string }[]> = {
  sale: [
    { value: "goods", label: "بيع بضائع (700)" },
    { value: "products", label: "بيع منتجات تامة (701)" },
    { value: "services", label: "تقديم خدمات (706)" },
  ],
  purchase: [
    { value: "goods", label: "شراء بضائع (380)" },
    { value: "products", label: "شراء مواد أولية (381)" },
    { value: "services", label: "شراء خدمات (604)" },
  ],
};

type SavedInvoice = {
  id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_type: string;
  nature?: string | null;
  seller_name: string;
  seller_nif: string | null;
  seller_address: string | null;
  buyer_name: string;
  buyer_nif: string | null;
  buyer_address: string | null;
  lines: unknown;
  totals: unknown;
};

const emptyLine = (): InvoiceLineInput => ({
  description: "",
  quantity: 1,
  unitPrice: 0,
  tvaRateKey: "standard",
});

function InvoicesPage() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listInvoices);
  const saveFn = useTypedServerFn(upsertInvoice);
  const delFn = useTypedServerFn(deleteInvoice);
  const mockFn = useTypedServerFn(getMockInvoiceData);
  const getCo = useTypedServerFn(getCompany);

  const ownerArg = useOwnerArg();
  const { data, isLoading } = useQuery({
    queryKey: ["tax-invoices", ownerArg.ownerId ?? "me"],
    queryFn: () => listFn(ownerArg),
  });
  const { data: coData } = useQuery({
    queryKey: ["company", ownerArg.ownerId ?? "me"],
    queryFn: () => getCo(ownerArg),
  });

  const co = coData?.company;
  const blankForm = () => ({
    id: undefined as string | undefined,
    invoice_type: "sale" as InvoiceType,
    nature: "goods" as InvoiceNature,
    invoice_number: `FAC-${Date.now().toString().slice(-6)}`,
    invoice_date: new Date().toISOString().slice(0, 10),
    // The other party: the client of a sale, the supplier of a purchase.
    buyer_name: "",
    buyer_nif: "",
    buyer_address: "",
    lines: [emptyLine()] as InvoiceLineInput[],
  });
  const [form, setForm] = useState(blankForm);
  const isSale = form.invoice_type === "sale";

  const totals = calcInvoiceTotals(form.lines.filter((l) => l.description));
  const entry = buildInvoiceEntry({
    invoice_number: form.invoice_number,
    invoice_date: form.invoice_date,
    invoice_type: form.invoice_type,
    nature: form.nature,
    counterparty: form.buyer_name || "—",
    totals,
  });

  const refreshDerived = () => {
    qc.invalidateQueries({ queryKey: ["tax-invoices"] });
    qc.invalidateQueries({ queryKey: ["g50-month"] });
    qc.invalidateQueries({ queryKey: ["scf-entries"] });
    qc.invalidateQueries({ queryKey: ["scf-balance"] });
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const { buyer_name, buyer_nif, buyer_address, ...rest } = form;
      const self = {
        name: co?.legal_name ?? "—",
        nif: co?.nif ?? null,
        address: co?.address ?? null,
      };
      const party = { name: buyer_name, nif: buyer_nif || null, address: buyer_address || null };
      const seller = isSale ? self : party;
      const buyer = isSale ? party : self;
      return saveFn({
        ...rest,
        seller_name: seller.name,
        seller_nif: seller.nif,
        seller_nis: isSale ? (co?.nis ?? null) : null,
        seller_rc: isSale ? (co?.rc ?? null) : null,
        seller_ai: isSale ? ((co as { ai?: string })?.ai ?? null) : null,
        seller_address: seller.address,
        buyer_name: buyer.name,
        buyer_nif: buyer.nif,
        buyer_address: buyer.address,
        ...ownerArg,
      } as never);
    },
    onSuccess: () => {
      toast.success(
        tr(form.id ? "عُدّلت الفاتورة وقيدها المحاسبي" : "حُفظت الفاتورة وسُجّل قيدها المحاسبي"),
      );
      setForm(blankForm());
      refreshDerived();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const editInvoice = (inv: SavedInvoice) => {
    const sale = inv.invoice_type !== "purchase";
    setForm({
      id: inv.id,
      invoice_type: sale ? "sale" : "purchase",
      nature: (inv.nature ?? "goods") as InvoiceNature,
      invoice_number: inv.invoice_number,
      invoice_date: inv.invoice_date,
      buyer_name: sale ? inv.buyer_name : inv.seller_name,
      buyer_nif: (sale ? inv.buyer_nif : inv.seller_nif) ?? "",
      buyer_address: (sale ? inv.buyer_address : inv.seller_address) ?? "",
      lines: (inv.lines as InvoiceLineInput[]) ?? [emptyLine()],
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const mockMut = useMutation({
    mutationFn: () => mockFn(),
    onSuccess: (d) => {
      setForm({
        ...blankForm(),
        invoice_number: d.mock.invoice_number,
        invoice_date: d.mock.invoice_date,
        buyer_name: d.mock.buyer_name,
        buyer_nif: d.mock.buyer_nif,
        buyer_address: d.mock.buyer_address,
        lines: d.mock.lines,
      });
      toast.success(tr("بيانات تجريبية"));
    },
  });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ id, ...ownerArg }),
    onSuccess: (_d, id) => {
      toast.success(tr("حُذفت الفاتورة وقيدها المحاسبي"));
      if (form.id === id) setForm(blankForm());
      refreshDerived();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const exportPdf = () =>
    exportInvoicePdf({
      invoiceNumber: form.invoice_number,
      invoiceDate: form.invoice_date,
      seller: isSale
        ? {
            name: co?.legal_name,
            nif: co?.nif ?? undefined,
            nis: co?.nis ?? undefined,
            rc: co?.rc ?? undefined,
            ai: (co as { ai?: string })?.ai,
            address: co?.address ?? undefined,
          }
        : { name: form.buyer_name, nif: form.buyer_nif, address: form.buyer_address },
      buyer: isSale
        ? { name: form.buyer_name, nif: form.buyer_nif, address: form.buyer_address }
        : { name: co?.legal_name, nif: co?.nif ?? undefined, address: co?.address ?? undefined },
      totals,
    });

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <FileText className="h-7 w-7 text-primary" /> {tr("فواتير مطابقة للقانون")}
        </h1>
        <Button variant="outline" onClick={() => mockMut.mutate()}>
          <Sparkles className="h-4 w-4 me-1" /> {tr("تجريبي")}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span>
              {form.id
                ? tr("تعديل الفاتورة {{v0}}", { v0: form.invoice_number })
                : tr("فاتورة جديدة")}
            </span>
            {form.id && (
              <Button size="sm" variant="ghost" onClick={() => setForm(blankForm())}>
                <Plus className="h-4 w-4 me-1" /> {tr("فاتورة جديدة")}
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>{tr("نوع الفاتورة")}</Label>
              <Select
                value={form.invoice_type}
                onValueChange={(v) => setForm({ ...form, invoice_type: v as InvoiceType })}
              >
                <SelectTrigger className="mt-1" aria-label={tr("نوع الفاتورة")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sale">{tr("فاتورة بيع (TVA محصّلة)")}</SelectItem>
                  <SelectItem value="purchase">
                    {tr("فاتورة شراء (TVA قابلة للاسترجاع)")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{tr("طبيعة العملية")}</Label>
              <Select
                value={form.nature}
                onValueChange={(v) => setForm({ ...form, nature: v as InvoiceNature })}
              >
                <SelectTrigger className="mt-1" aria-label={tr("طبيعة العملية")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NATURES[form.invoice_type].map((n) => (
                    <SelectItem key={n.value} value={n.value}>
                      {tr(n.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <Label>{tr("رقم الفاتورة")}</Label>
              <Input
                value={form.invoice_number}
                onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>{tr("التاريخ")}</Label>
              <Input
                type="date"
                value={form.invoice_date}
                onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>{isSale ? tr("الزبون") : tr("المورّد")}</Label>
              <Input
                value={form.buyer_name}
                onChange={(e) => setForm({ ...form, buyer_name: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label>{isSale ? tr("NIF الزبون") : tr("NIF المورّد")}</Label>
              <Input
                value={form.buyer_nif}
                onChange={(e) => setForm({ ...form, buyer_nif: e.target.value })}
                className="mt-1"
              />
            </div>
            <div className="md:col-span-2">
              <Label>{tr("العنوان")}</Label>
              <Input
                value={form.buyer_address}
                onChange={(e) => setForm({ ...form, buyer_address: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <Label>{tr("البنود")}</Label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setForm({ ...form, lines: [...form.lines, emptyLine()] })}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {form.lines.map((line, i) => (
              <div key={i} className="grid md:grid-cols-5 gap-2">
                <Input
                  placeholder={tr("الوصف")}
                  value={line.description}
                  className="md:col-span-2"
                  onChange={(e) => {
                    const n = [...form.lines];
                    n[i] = { ...line, description: e.target.value };
                    setForm({ ...form, lines: n });
                  }}
                />
                <Input
                  type="number"
                  placeholder={tr("الكمية")}
                  value={line.quantity || ""}
                  onChange={(e) => {
                    const n = [...form.lines];
                    n[i] = { ...line, quantity: Number(e.target.value) };
                    setForm({ ...form, lines: n });
                  }}
                />
                <Input
                  type="number"
                  placeholder="PU HT"
                  value={line.unitPrice || ""}
                  onChange={(e) => {
                    const n = [...form.lines];
                    n[i] = { ...line, unitPrice: Number(e.target.value) };
                    setForm({ ...form, lines: n });
                  }}
                />
                <div className="flex gap-1">
                  <Select
                    value={line.tvaRateKey}
                    onValueChange={(v) => {
                      const n = [...form.lines];
                      n[i] = { ...line, tvaRateKey: v as InvoiceLineInput["tvaRateKey"] };
                      setForm({ ...form, lines: n });
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="standard">19%</SelectItem>
                      <SelectItem value="reduced">9%</SelectItem>
                      <SelectItem value="exempt">0%</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      setForm({ ...form, lines: form.lines.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-3 gap-2 p-3 bg-muted rounded-lg">
            <div>
              HT: <strong>{fmt(totals.totalHt)}</strong>
            </div>
            <div>
              TVA: <strong>{fmt(totals.totalTva)}</strong>
            </div>
            <div>
              {tr("المجموع مع الرسم:")} <strong>{fmt(totals.totalTtc)}</strong>
            </div>
          </div>

          {totals.totalTtc > 0 && (
            <div className="p-3 border rounded-lg">
              <p className="font-medium text-sm mb-2">
                {tr("القيد الذي يُسجَّل في المحاسبة عند الحفظ")}
              </p>
              <EntryLines lines={entry.lines} />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
              <Save className="h-4 w-4 me-1" /> {form.id ? tr("حفظ التعديل") : tr("حفظ")}
            </Button>
            <Button variant="outline" onClick={exportPdf}>
              <Download className="h-4 w-4 me-1" /> PDF
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportInvoiceExcel({
                  invoiceNumber: form.invoice_number,
                  invoiceDate: form.invoice_date,
                  seller: { name: co?.legal_name },
                  buyer: { name: form.buyer_name },
                  totals,
                })
              }
            >
              <FileSpreadsheet className="h-4 w-4 me-1" /> Excel
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tr("الفواتير المحفوظة")}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Loader2 className="animate-spin" />
          ) : (
            <div className="space-y-2">
              {(data?.invoices ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">
                  {tr(
                    "لا توجد فواتير بعد. كل فاتورة تحفظها تُسجَّل في المحاسبة وتظهر في G50 شهرها.",
                  )}
                </p>
              )}
              {(data?.invoices ?? []).map((inv: SavedInvoice) => {
                const sale = inv.invoice_type !== "purchase";
                return (
                  <div
                    key={inv.id}
                    className={`flex justify-between items-center border rounded-lg p-3 ${form.id === inv.id ? "border-primary" : ""}`}
                  >
                    <div>
                      <p className="font-medium flex items-center gap-2">
                        {inv.invoice_number}
                        <Badge variant={sale ? "secondary" : "outline"}>
                          {sale ? tr("بيع") : tr("شراء")}
                        </Badge>
                      </p>
                      <p className="text-xs">
                        {sale ? inv.buyer_name : inv.seller_name} — {inv.invoice_date}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="me-2">
                        {fmt(Number((inv.totals as { totalTtc?: number })?.totalTtc ?? 0))}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={tr("تعديل")}
                        onClick={() => editInvoice(inv)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={tr("حذف")}
                        onClick={() => delMut.mutate(inv.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
