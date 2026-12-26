import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOwnerArg } from "@/lib/acting-client";
import { addAccount, type Books } from "@/lib/books.functions";
import { SCF_ACCOUNT_CLASSES } from "@/lib/tax/constants";
import { arabicAccount, SCF_CHART } from "@/lib/tax/scf-chart";
import { currentLang, tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

/** The company's own accounts, and the chart it can take others from. */
export function AccountsTab({ books, refresh }: { books: Books; refresh: () => void }) {
  const ownerArg = useOwnerArg();
  const addFn = useTypedServerFn(addAccount);
  const [q, setQ] = useState("");
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const add = useMutation({
    mutationFn: (a: { code: string; label: string }) => addFn({ ...a, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("أُضيف الحساب إلى مدونتك"));
      setCode("");
      setLabel("");
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const mine = new Set(books.accounts.map((a) => a.code));
  const needle = q.trim().toLowerCase();
  const found = SCF_CHART.filter(
    ([c, fr, ar]) =>
      !mine.has(c) &&
      (!needle || c.startsWith(needle) || fr.toLowerCase().includes(needle) || ar.includes(needle)),
  );
  const fr = currentLang() !== "ar";
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="space-y-4">
        <h2 className="text-lg font-bold">
          {tr("حساباتي ({{v0}})", { v0: books.accounts.length })}
        </h2>
        {SCF_ACCOUNT_CLASSES.map((c) => {
          const rows = books.accounts.filter((a) => a.class_num === c.class);
          if (!rows.length) return null;
          return (
            <div key={c.class} className="rounded-xl border bg-card px-4 py-3">
              <h3 className="text-sm font-semibold">
                {tr("الصنف {{v0}}", { v0: c.class })}: {fr ? c.labelFr : c.labelAr}
              </h3>
              <ul className="mt-1 text-sm">
                {rows.map((a) => (
                  <li key={a.code} className="flex gap-3 border-t py-1.5 first:border-t-0">
                    <bdi dir="ltr" className="w-14 shrink-0 font-medium tabular-nums">
                      {a.code}
                    </bdi>
                    <span>{(!fr && arabicAccount(a.code)) || <bdi>{a.label}</bdi>}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-bold">{tr("أضف حساباً")}</h2>
        <div className="space-y-1.5">
          <Label htmlFor="chart-search">{tr("ابحث في مدونة SCF برقم أو كلمة")}</Label>
          <Input
            id="chart-search"
            type="search"
            dir="auto"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <ul className="max-h-96 overflow-y-auto rounded-xl border bg-card px-3 text-sm">
          {found.map(([c, french, arabic]) => (
            <li
              key={c}
              className="flex items-center justify-between gap-3 border-t py-1.5 first:border-t-0"
            >
              <span className="flex gap-3">
                <bdi dir="ltr" className="w-10 shrink-0 font-medium tabular-nums">
                  {c}
                </bdi>
                <span>{fr ? french : arabic}</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={add.isPending}
                aria-label={tr("أضف الحساب {{v0}}", { v0: c })}
                onClick={() => add.mutate({ code: c, label: french })}
              >
                <Plus aria-hidden /> {tr("أضف")}
              </Button>
            </li>
          ))}
          {!found.length && (
            <li className="py-4 text-muted-foreground">
              {tr("لا يوجد في القائمة. اكتبه بنفسك في الأسفل.")}
            </li>
          )}
        </ul>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            add.mutate({ code, label });
          }}
          className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[8rem_minmax(0,1fr)]"
        >
          <p className="text-sm text-muted-foreground sm:col-span-2">
            {tr("حساب فرعي خاص بك، مثل 5121 لبنك ثانٍ:")}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="new-code">{tr("الرقم")}</Label>
            <Input
              id="new-code"
              dir="ltr"
              inputMode="numeric"
              required
              pattern="[1-7][0-9]{1,9}"
              title={tr("من رقمين إلى عشرة أرقام، يبدأ برقم الصنف من 1 إلى 7")}
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-label">{tr("التسمية")}</Label>
            <Input
              id="new-label"
              dir="auto"
              required
              minLength={2}
              maxLength={200}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            className="sm:col-span-2 sm:justify-self-start"
            disabled={add.isPending}
          >
            {tr("أضف الحساب")}
          </Button>
        </form>
      </section>
    </div>
  );
}
