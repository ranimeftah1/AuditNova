import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, FilePlus2, Loader2, Send, TriangleAlert, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { addRoomInvoice, decideRoomG50, type getRoomFile } from "@/lib/rooms.functions";
import { monthEnd } from "@/lib/tax/journal";
import type { InvoiceNature } from "@/lib/tax/constants";
import { fmtDate, fmtMoney, fmtMonth, joinFacts } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export type RoomFile = NonNullable<Awaited<ReturnType<typeof getRoomFile>>>;

const NATURES: Record<"sale" | "purchase", [InvoiceNature, string][]> = {
  sale: [
    ["goods", "بيع بضائع"],
    ["products", "بيع منتجات مصنّعة"],
    ["services", "تقديم خدمات"],
  ],
  purchase: [
    ["goods", "شراء بضائع"],
    ["products", "شراء مواد أولية"],
    ["services", "خدمات ودراسات"],
  ],
};

/** The rows whose amount has just changed, lit for a few seconds: everyone sees what moved. */
function useMoved(figures: RoomFile["figures"]) {
  const before = useRef(figures);
  const [moved, setMoved] = useState<string[]>([]);
  useEffect(() => {
    const keys = (Object.keys(figures) as (keyof typeof figures)[]).filter(
      (k) => figures[k] !== before.current[k],
    );
    before.current = figures;
    if (!keys.length) return;
    setMoved(keys);
    const t = setTimeout(() => setMoved([]), 6000);
    return () => clearTimeout(t);
  }, [figures]);
  return moved;
}

function AddInvoice({
  roomId,
  file,
  onDone,
}: {
  roomId: string;
  file: RoomFile;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const addFn = useTypedServerFn(addRoomInvoice);
  const first = `${file.year}-${String(file.month).padStart(2, "0")}-01`;
  const last = monthEnd(file.year, file.month);
  const today = new Date().toISOString().slice(0, 10);
  const [type, setType] = useState<"sale" | "purchase">("purchase");
  const [nature, setNature] = useState<InvoiceNature>("goods");
  const [number, setNumber] = useState("");
  const [party, setParty] = useState("");
  const [date, setDate] = useState(today >= first && today <= last ? today : last);
  const [amount, setAmount] = useState("");
  const [rateKey, setRate] = useState<"standard" | "reduced" | "exempt">("standard");

  const add = useMutation({
    mutationFn: () => {
      if (!number.trim() || !party.trim()) throw new Error("اكتب رقم الفاتورة واسم الطرف الآخر");
      if (!(Number(amount) > 0)) throw new Error("اكتب المبلغ خارج الرسم");
      return addFn({
        roomId,
        type,
        nature,
        number,
        party,
        date,
        amountHt: Number(amount),
        rateKey,
      });
    },
    onSuccess: () => {
      toast.success(tr("دخلت الفاتورة وتحدّثت الأرقام عند كل الحاضرين"));
      qc.invalidateQueries({ queryKey: ["room", roomId] });
      qc.invalidateQueries({ queryKey: ["room-file", roomId] });
      onDone();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <form
      className="grid gap-3 rounded-xl border border-primary/40 p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
    >
      <div className="space-y-1.5">
        <Label>{tr("نوع الفاتورة")}</Label>
        <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
          <SelectTrigger aria-label={tr("نوع الفاتورة")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="purchase">{tr("شراء")}</SelectItem>
            <SelectItem value="sale">{tr("بيع")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>{tr("طبيعة العملية")}</Label>
        <Select value={nature} onValueChange={(v) => setNature(v as InvoiceNature)}>
          <SelectTrigger aria-label={tr("طبيعة العملية")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {NATURES[type].map(([k, l]) => (
              <SelectItem key={k} value={k}>
                {tr(l)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ri-number">{tr("رقم الفاتورة")}</Label>
        <Input id="ri-number" value={number} onChange={(e) => setNumber(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ri-party">{type === "purchase" ? tr("المورّد") : tr("الزبون")}</Label>
        <Input id="ri-party" value={party} onChange={(e) => setParty(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ri-date">{tr("التاريخ")}</Label>
        <Input
          id="ri-date"
          type="date"
          min={first}
          max={last}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-[1fr_6rem] gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="ri-amount">{tr("المبلغ خارج الرسم (دج)")}</Label>
          <Input
            id="ri-amount"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>TVA</Label>
          <Select value={rateKey} onValueChange={(v) => setRate(v as typeof rateKey)}>
            <SelectTrigger aria-label="TVA">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="standard">19%</SelectItem>
              <SelectItem value="reduced">9%</SelectItem>
              <SelectItem value="exempt">0%</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={add.isPending}>
          {add.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
          {tr("أدخل الفاتورة")}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {tr("إلغاء")}
        </Button>
      </div>
    </form>
  );
}

function fileState(f: RoomFile): { ok: boolean; text: string } {
  if (f.approval === "requested") {
    return f.upToDate
      ? { ok: true, text: tr("أرسله المحاسب، وينتظر موافقة المؤسسة.") }
      : { ok: false, text: tr("تغيّرت الأرقام بعد إرسال التصريح للموافقة.") };
  }
  if (f.approval === "rejected") {
    return {
      ok: false,
      text: f.note
        ? tr("أعادته المؤسسة للتعديل: {{v0}}", { v0: f.note })
        : tr("أعادته المؤسسة للتعديل."),
    };
  }
  if (f.status === "none") return { ok: false, text: tr("لم يُحفظ هذا التصريح بعد.") };
  if (f.status === "draft") return { ok: false, text: tr("محفوظ كمسودة.") };
  return f.upToDate
    ? { ok: true, text: tr("صادقت عليه المؤسسة.") }
    : { ok: false, text: tr("تغيّرت الأرقام بعد المصادقة على التصريح.") };
}

export function RoomFilePanel({
  roomId,
  file,
  company,
  isFileOwner,
  canEdit,
}: {
  roomId: string;
  file: RoomFile;
  company: string;
  isFileOwner: boolean;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const decideFn = useTypedServerFn(decideRoomG50);
  const [adding, setAdding] = useState(false);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const moved = useMoved(file.figures);
  const f = file.figures;

  const decide = useMutation({
    mutationFn: (v: { action: "send" | "validate" | "return"; note?: string }) =>
      decideFn({ roomId, seenTotal: f.totalDue, ...v }),
    onSuccess: (_r, v) => {
      toast.success(
        v.action === "send"
          ? tr("أُرسل التصريح إلى المؤسسة للموافقة")
          : v.action === "validate"
            ? tr("صادقت على التصريح وسُجّل قيده في المحاسبة")
            : tr("أُعيد التصريح إلى المحاسب"),
      );
      setReturning(false);
      setNote("");
    },
    onError: (e: Error) => toast.error(tr(e.message)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["room", roomId] });
      qc.invalidateQueries({ queryKey: ["room-file", roomId] });
    },
  });

  const rows: { key: keyof typeof f; label: string; strong?: boolean; show?: boolean }[] = [
    { key: "collectee", label: tr("الرسم على المبيعات (TVA المحصّلة)") },
    { key: "deductible", label: tr("الرسم على المشتريات (TVA القابلة للاسترجاع)") },
    { key: "creditCarried", label: tr("رصيد مرحّل من الشهر السابق"), show: f.creditCarried > 0 },
    { key: "net", label: tr("TVA الواجب دفعها"), strong: true },
    { key: "creditToCarry", label: tr("رصيد يُرحّل للشهر القادم"), show: f.creditToCarry > 0 },
    { key: "irg", label: tr("IRG المقتطع من الأجور") },
    { key: "ibs", label: tr("التسبيق على الأرباح"), show: f.ibs > 0 },
    { key: "tls", label: tr("الرسم المحلي للتضامن"), show: f.tls > 0 },
  ];
  const state = fileState(file);
  const settled =
    file.upToDate && (file.approval === "requested" ? !isFileOwner : file.status === "validated");
  const drift = file.openingTotal === null ? 0 : f.totalDue - file.openingTotal;

  return (
    <section
      aria-label={tr("الملف على الطاولة")}
      className="min-w-0 space-y-4 rounded-2xl border bg-card p-4 md:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">
          {tr("تصريح G50، {{v0}}", { v0: fmtMonth(file.year, file.month) })}
        </h2>
        <p className="text-sm text-muted-foreground">{company}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        {tr("محسوب الآن من فواتير الشهر ({{v0}}) وكشوف أجوره ({{v1}}). آخر أجل للإيداع: {{v2}}.", {
          v0: file.counts.invoices,
          v1: file.counts.slips,
          v2: fmtDate(file.deadline),
        })}
      </p>

      <table className="w-full text-sm md:text-base">
        <thead className="sr-only">
          <tr>
            <th>{tr("البند")}</th>
            <th>{tr("المبلغ")}</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => r.show !== false)
            .map((r) => (
              <tr
                key={r.key}
                className={cn(
                  "border-b transition-colors duration-700",
                  moved.includes(r.key) && "bg-primary/15",
                )}
              >
                <th
                  scope="row"
                  className={cn("py-3 pe-3 text-start", r.strong ? "font-bold" : "font-normal")}
                >
                  {r.label}
                </th>
                <td
                  className={cn(
                    "whitespace-nowrap py-3 text-end tabular-nums",
                    r.strong && "font-bold",
                  )}
                >
                  {fmtMoney(f[r.key])}
                </td>
              </tr>
            ))}
          <tr
            className={cn(
              "transition-colors duration-700",
              moved.includes("totalDue") && "bg-primary/15",
            )}
          >
            <th scope="row" className="py-4 pe-3 text-start text-lg font-bold">
              {tr("المجموع المستحق")}
            </th>
            <td
              data-testid="room-total"
              className="whitespace-nowrap py-4 text-end text-2xl font-bold tabular-nums text-primary"
            >
              {fmtMoney(f.totalDue)}
            </td>
          </tr>
        </tbody>
      </table>
      {drift !== 0 && (
        <p className="text-sm">
          {tr("منذ فتح الغرفة: {{v0}}", {
            v0: `${drift > 0 ? "+" : "−"}${fmtMoney(Math.abs(drift))}`,
          })}
        </p>
      )}

      <div role="status" className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm">
        {state.ok ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        )}
        <p>{state.text}</p>
      </div>

      {canEdit && !returning && (
        <div className="flex flex-wrap gap-2">
          {isFileOwner ? (
            <Button
              disabled={settled || decide.isPending}
              onClick={() => decide.mutate({ action: "validate" })}
            >
              <CheckCircle2 className="me-1 h-4 w-4" /> {tr("صادق على التصريح")}
            </Button>
          ) : (
            <Button
              disabled={settled || decide.isPending}
              onClick={() => decide.mutate({ action: "send" })}
            >
              <Send className="me-1 h-4 w-4" /> {tr("أرسل للموافقة")}
            </Button>
          )}
          {isFileOwner && file.approval === "requested" && (
            <Button
              variant="outline"
              disabled={decide.isPending}
              onClick={() => setReturning(true)}
            >
              <Undo2 className="me-1 h-4 w-4" /> {tr("أعده للتعديل")}
            </Button>
          )}
          {!adding && (
            <Button variant="outline" onClick={() => setAdding(true)}>
              <FilePlus2 className="me-1 h-4 w-4" /> {tr("أضف فاتورة ناقصة")}
            </Button>
          )}
        </div>
      )}
      {returning && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            decide.mutate({ action: "return", note: note.trim() || undefined });
          }}
        >
          <Label htmlFor="return-note">{tr("ما الذي يجب تعديله؟")}</Label>
          <Input
            id="return-note"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={decide.isPending}>
              {tr("أعده للتعديل")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setReturning(false)}>
              {tr("إلغاء")}
            </Button>
          </div>
        </form>
      )}
      {canEdit && adding && (
        <AddInvoice roomId={roomId} file={file} onDone={() => setAdding(false)} />
      )}

      {canEdit && file.invoices.length > 0 && (
        <details className="rounded-xl border">
          <summary className="cursor-pointer p-3 text-sm font-semibold">
            {tr("فواتير الشهر ({{v0}})", { v0: file.invoices.length })}
          </summary>
          <ul className="divide-y border-t text-sm">
            {file.invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  <strong>{i.number}</strong> {i.party}
                  <span className="block text-muted-foreground">
                    {joinFacts([i.type === "purchase" ? tr("شراء") : tr("بيع"), fmtDate(i.date)])}
                  </span>
                </span>
                <span className="text-end tabular-nums">
                  {fmtMoney(i.ht)}
                  <span className="block text-muted-foreground">TVA {fmtMoney(i.tva)}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!canEdit && (
        <p className="text-sm text-muted-foreground">
          {tr("ترى المجاميع فقط. تعديل الملف للمؤسسة ومحاسبها.")}
        </p>
      )}
    </section>
  );
}
