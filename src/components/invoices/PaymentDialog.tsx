import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { NumberInput } from "@/components/memo/NumberInput";
import { isSale, partyOf, todayIso, type InvoiceView } from "@/components/invoices/model";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOwnerArg } from "@/lib/acting-client";
import { addInvoicePayment, deleteInvoicePayment } from "@/lib/books.functions";
import { dz } from "@/lib/dz";
import { comma } from "@/lib/format-time";
import { METHOD_NAMES, PAYMENT_METHODS, type PaymentMethod } from "@/lib/tax/invoicing";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

/** The payments of one invoice: those received, and the next one. */
export function PaymentDialog({
  view,
  close,
  changed,
}: {
  view: InvoiceView;
  close: () => void;
  changed: () => void;
}) {
  const { invoice } = view;
  const ownerArg = useOwnerArg();
  const addFn = useTypedServerFn(addInvoicePayment);
  const removeFn = useTypedServerFn(deleteInvoicePayment);
  const [amount, setAmount] = useState(view.left);
  const [paidOn, setPaidOn] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>(
    (invoice.payment_method as PaymentMethod | null) ?? "transfer",
  );
  const [note, setNote] = useState("");
  const add = useMutation({
    mutationFn: () => addFn({ invoiceId: invoice.id, paidOn, amount, method, note, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("سُجّلت الدفعة وقيدها المحاسبي"));
      changed();
      close();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("حُذفت الدفعة وقيدها"));
      changed();
      close();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-start">
            {isSale(invoice) ? tr("دفعات الزبون") : tr("دفعاتك للمورّد")}
          </DialogTitle>
          <DialogDescription className="text-start">
            <bdi>{invoice.invoice_number}</bdi> — <bdi>{partyOf(invoice)}</bdi>.{" "}
            {view.left > 0
              ? tr("بقي {{v0}} دج من {{v1}} دج.", { v0: dz(view.left), v1: dz(view.total) })
              : tr("مدفوعة كاملة: {{v0}} دج.", { v0: dz(view.total) })}
          </DialogDescription>
        </DialogHeader>
        {view.paid.length > 0 && (
          <ul className="rounded-lg border px-3 text-sm">
            {view.paid.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 border-t py-1.5 first:border-t-0"
              >
                <span>
                  <strong>{tr("{{v0}} دج", { v0: dz(Number(p.amount_dzd)) })}</strong>
                  {comma()}
                  {tr(METHOD_NAMES[p.method as PaymentMethod])}
                  {comma()}
                  <bdi>{p.paid_on}</bdi>
                  {p.note && (
                    <span className="block text-muted-foreground">
                      <bdi>{p.note}</bdi>
                    </span>
                  )}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={remove.isPending}
                  aria-label={tr("احذف دفعة {{v0}}", { v0: p.paid_on })}
                  onClick={() => remove.mutate(p.id)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {view.left > 0 && (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (amount > 0) add.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">{tr("المبلغ (دج)")}</Label>
                <NumberInput id="pay-amount" value={amount} max={view.left} onChange={setAmount} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-day">{tr("تاريخ الدفع")}</Label>
                <Input
                  id="pay-day"
                  type="date"
                  required
                  max={todayIso()}
                  value={paidOn}
                  onChange={(e) => setPaidOn(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-method">{tr("طريقة الدفع")}</Label>
                <Select value={method} onValueChange={(v) => v && setMethod(v as PaymentMethod)}>
                  <SelectTrigger id="pay-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {tr(METHOD_NAMES[m])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-note">{tr("ملاحظة (اختياري)")}</Label>
                <Input
                  id="pay-note"
                  dir="auto"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" disabled={add.isPending || amount <= 0}>
              {add.isPending && <Loader2 className="animate-spin" aria-hidden />}
              {tr("سجّل الدفعة")}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
