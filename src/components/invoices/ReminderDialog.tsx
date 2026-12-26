import { useState } from "react";
import { toast } from "sonner";
import { Copy, Mail } from "lucide-react";
import { partyOf, type Company, type InvoiceView } from "@/components/invoices/model";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { num } from "@/lib/dz";
import { currentLang, tr } from "@/lib/tr";

/** The letter follows the language chosen for it, not the one of the page. */
function letter(lang: "ar" | "fr", v: InvoiceView, company: string) {
  const { invoice_number: number, invoice_date: date, due_date: due } = v.invoice;
  const left = num(v.left);
  return lang === "fr"
    ? {
        subject: `Facture ${number} : règlement en attente`,
        text: `Bonjour,

Sauf erreur de notre part, la facture ${number} du ${date} n'est pas encore réglée. Il reste ${left} DA, attendus le ${due ?? date}.

Si le paiement est déjà parti, merci de nous en envoyer la preuve et de ne pas tenir compte de ce message. Sinon, pouvez-vous nous dire à quelle date nous le recevrons ?

Cordialement,
${company}`,
      }
    : {
        subject: `الفاتورة ${number}: دفع في الانتظار`,
        text: `السلام عليكم،

ما لم يكن هناك سهو منا، لم تُدفع بعد الفاتورة رقم ${number} المؤرخة في ${date}. الباقي ${left} دج، وكان أجله ${due ?? date}.

إذا أرسلتم الدفع فنرجو أن ترسلوا لنا وصله وتعتبروا هذه الرسالة لاغية. وإلا فنرجو أن تخبرونا بتاريخ وصوله.

مع التحية،
${company}`,
      };
}

export function ReminderDialog({
  view,
  company,
  close,
}: {
  view: InvoiceView;
  company: Company;
  close: () => void;
}) {
  const [lang, setLang] = useState<"ar" | "fr">(currentLang() === "ar" ? "ar" : "fr");
  const name = company?.legal_name ?? "";
  const [text, setText] = useState(() => letter(lang, view, name).text);
  const { subject } = letter(lang, view, name);
  const pick = (l: "ar" | "fr") => {
    setLang(l);
    setText(letter(l, view, name).text);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(tr("نُسخت الرسالة"));
    } catch {
      toast.error(tr("لم تُنسخ الرسالة. حدّدها وانسخها بيدك."));
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-start">
            {tr("تذكير بالدفع: {{v0}}", { v0: partyOf(view.invoice) })}
          </DialogTitle>
          <DialogDescription className="text-start">
            {tr("تأخر {{v0}} يوماً. عدّل الرسالة، ثم أرسلها من بريدك أو انسخها.", {
              v0: view.lateDays,
            })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2" role="group" aria-label={tr("لغة الرسالة")}>
          {(["ar", "fr"] as const).map((l) => (
            <Button
              key={l}
              size="sm"
              variant={lang === l ? "default" : "outline"}
              aria-pressed={lang === l}
              onClick={() => pick(l)}
            >
              {l === "ar" ? "العربية" : "Français"}
            </Button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reminder">{tr("الرسالة")}</Label>
          <Textarea
            id="reminder"
            rows={11}
            dir={lang === "ar" ? "rtl" : "ltr"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <a
              href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
            >
              <Mail aria-hidden /> {tr("افتح في بريدي")}
            </a>
          </Button>
          <Button variant="outline" onClick={() => void copy()}>
            <Copy aria-hidden /> {tr("انسخ الرسالة")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
