import { createFileRoute } from "@tanstack/react-router";
import { tr } from "@/lib/tr";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Calculator, Scale } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { calcAnnualTax } from "@/lib/tax.functions";

export const Route = createFileRoute("/_authenticated/dashboard/annual-tax")({
  head: () => ({
    meta: [{ title: "Bilan fiscal — AuditNova" }, { name: "robots", content: "noindex" }],
  }),
  component: AnnualTaxPage,
});

const fmt = (n: number) =>
  new Intl.NumberFormat("ar-DZ", {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(n);

function AnnualTaxPage() {
  const calcFn = useTypedServerFn(calcAnnualTax);
  const [revenue, setRevenue] = useState(0);
  const [expenses, setExpenses] = useState(0);
  const [ibsRegime, setIbsRegime] = useState<"standard" | "production" | "construction">(
    "standard",
  );
  const [tlsActivity, setTlsActivity] = useState<"none" | "mining" | "pipeline">("none");
  const [result, setResult] = useState<{ profit: number; ibs: number; tls: number } | null>(null);

  const mut = useMutation({
    mutationFn: () => calcFn({ revenue, expenses, ibsRegime, tlsActivity }),
    onSuccess: (d) => setResult(d),
  });

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <Scale className="h-7 w-7 text-primary" /> {tr("الحصيلة الجبائية السنوية (G4 / IBS)")}
      </h1>

      <Card>
        <CardHeader>
          <CardTitle>{tr("المعطيات السنوية")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>{tr("رقم الأعمال خارج الرسم")}</Label>
            <Input
              type="number"
              value={revenue || ""}
              onChange={(e) => setRevenue(Number(e.target.value))}
              className="mt-1"
            />
          </div>
          <div>
            <Label>{tr("الأعباء القابلة للخصم")}</Label>
            <Input
              type="number"
              value={expenses || ""}
              onChange={(e) => setExpenses(Number(e.target.value))}
              className="mt-1"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label>{tr("نظام IBS")}</Label>
              <Select value={ibsRegime} onValueChange={(v) => setIbsRegime(v as typeof ibsRegime)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="production">{tr("19% — إنتاج السلع")}</SelectItem>
                  <SelectItem value="construction">
                    {tr("23% — البناء والأشغال العمومية والري والسياحة")}
                  </SelectItem>
                  <SelectItem value="standard">{tr("26% — الأنشطة الأخرى")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{tr("الرسم المحلي للتضامن")}</Label>
              <Select
                value={tlsActivity}
                onValueChange={(v) => setTlsActivity(v as typeof tlsActivity)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("غير معني (أغلب الأنشطة)")}</SelectItem>
                  <SelectItem value="mining">{tr("الأنشطة المنجمية (1.5%)")}</SelectItem>
                  <SelectItem value="pipeline">{tr("نقل المحروقات بالأنابيب (3%)")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={() => mut.mutate()}>
            <Calculator className="h-4 w-4 me-1" /> {tr("احسب")}
          </Button>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardContent
            className={`pt-6 grid gap-4 ${result.tls > 0 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
          >
            <div>
              <p className="text-sm text-muted-foreground">{tr("النتيجة الخاضعة للضريبة")}</p>
              <p className="text-xl font-bold">{fmt(result.profit)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{tr("IBS السنوي")}</p>
              <p className="text-xl font-bold">{fmt(result.ibs)}</p>
            </div>
            {result.tls > 0 && (
              <div>
                <p className="text-sm text-muted-foreground">{tr("الرسم المحلي للتضامن السنوي")}</p>
                <p className="text-xl font-bold">{fmt(result.tls)}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
