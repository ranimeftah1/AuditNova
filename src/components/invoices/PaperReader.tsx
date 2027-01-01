import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Camera, CheckCircle2, Loader2, TriangleAlert, ZoomIn, ZoomOut } from "lucide-react";
import type { Company, InvoiceForm } from "@/components/invoices/model";
import { todayIso } from "@/components/invoices/model";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dz } from "@/lib/dz";
import {
  formOfReading,
  kindOf,
  type KnownInvoice,
  type ReadInvoice,
  type ReadingNote,
} from "@/lib/invoice-reading";
import { readInvoicePicture } from "@/lib/invoice-reading.functions";
import { MAX_PAGES, pagesOf } from "@/lib/picture";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Paper = ReadInvoice & { pages: string[] };

/**
 * Papers to enter, one after the other: each is read, checked by the member and
 * saved before the next one is sent.
 */
export function usePapers({
  company,
  known,
  nextNumber,
  open,
}: {
  company: Company;
  known: KnownInvoice[];
  nextNumber: string;
  open: (form: InvoiceForm) => void;
}) {
  const readFn = useTypedServerFn(readInvoicePicture);
  const [files, setFiles] = useState<File[]>([]);
  const [at, setAt] = useState(0);
  const [pages, setPages] = useState<string[]>([]);
  const read = useMutation({
    mutationFn: async (file: File): Promise<Paper> => {
      const { pages, total } = await pagesOf(file);
      setPages(pages);
      const { reading } = await readFn({ pages });
      const paper = formOfReading(reading, company, { today: todayIso(), nextNumber, known });
      if (total > MAX_PAGES) {
        paper.notes.unshift({
          text: "عدد صفحات الملف {{v0}}. قرأنا الأولى والثانية والأخيرة: أضف ما نقص من الأسطر.",
          vars: { v0: total },
        });
      }
      return { ...paper, pages };
    },
    onSuccess: (paper) => open(paper.form),
  });
  const go = (list: File[], i: number) => {
    setFiles(list);
    setAt(i);
    setPages([]);
    if (list[i]) read.mutate(list[i]);
    else read.reset();
  };
  return {
    active: files.length > at,
    at,
    total: files.length,
    name: files[at]?.name ?? "",
    pages,
    busy: read.isPending,
    error: read.error,
    paper: read.data ?? null,
    start: (list: File[]) => go(list, 0),
    again: () => go(files, at),
    /** The paper on screen is done with, saved or not. */
    next: () => (at + 1 < files.length ? go(files, at + 1) : go([], 0)),
    stop: () => go([], 0),
  };
}
export type Papers = ReturnType<typeof usePapers>;

const SEEN = "auditnova_paper_reading";
const seen = () => {
  try {
    return window.localStorage.getItem(SEEN) === "1";
  } catch {
    return false;
  }
};

/** The button, and, the first time, what happens to the picture. */
export function ReadPaperButton({
  disabled,
  start,
}: {
  disabled: boolean;
  start: Papers["start"];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [explain, setExplain] = useState(false);
  const choose = () => {
    setExplain(false);
    try {
      window.localStorage.setItem(SEEN, "1");
    } catch {
      // Storage unavailable: the explanation comes back next time.
    }
    input.current?.click();
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        aria-label={tr("صور الفواتير")}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) start(files);
        }}
      />
      <Button
        variant="outline"
        disabled={disabled}
        onClick={() => (seen() ? choose() : setExplain(true))}
      >
        <Camera aria-hidden /> {tr("اقرأ من صورة")}
      </Button>
      <Dialog open={explain} onOpenChange={setExplain}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("فاتورة من صورة")}</DialogTitle>
            <DialogDescription>
              {tr("اختر صورة أو PDF، فتتعبأ خانات الفاتورة. أنت تراجعها ثم تحفظ.")}
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1.5 ps-5 text-sm">
            <li>{tr("صوّر الورقة كاملة، من فوقها وفي ضوء جيد.")}</li>
            <li>{tr("تستطيع اختيار عدة فواتير: نقرؤها واحدة بعد الأخرى.")}</li>
            <li>{tr("كل ورقة تُحسب سؤالاً واحداً من أسئلة المساعد لهذا اليوم.")}</li>
            <li>
              {tr(
                "تقرأ الصورة خدمة Cloudflare التي تستضيف الموقع. لا نحتفظ بالصورة، ولا تُستعمل لتدريب النماذج.",
              )}
            </li>
          </ul>
          <DialogFooter>
            <Button onClick={choose}>{tr("اختر الصور")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

const counter = (p: Papers) =>
  p.total > 1 ? tr("الورقة {{v0}} من {{v1}}", { v0: p.at + 1, v1: p.total }) : null;

/** While a paper is being read, and when it could not be. */
export function PaperProgress({ papers }: { papers: Papers }) {
  if (!papers.active || (!papers.busy && !papers.error)) return null;
  const more = papers.total - papers.at - 1;
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5">
      {papers.pages[0] && (
        <img src={papers.pages[0]} alt="" className="h-28 w-20 rounded border object-cover" />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        {counter(papers) && <p className="text-sm text-muted-foreground">{counter(papers)}</p>}
        {papers.busy ? (
          <p role="status" className="flex items-center gap-2 font-medium">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
            {tr("نقرأ الورقة. قد يأخذ هذا نصف دقيقة.")}
          </p>
        ) : (
          <p role="alert" className="font-medium">
            {tr(papers.error?.message ?? "")}
          </p>
        )}
        <p className="truncate text-sm text-muted-foreground">
          <bdi>{papers.name}</bdi>
        </p>
      </div>
      {!papers.busy && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={papers.again}>
            {tr("أعد المحاولة")}
          </Button>
          {more > 0 && (
            <Button size="sm" variant="outline" onClick={papers.next}>
              {tr("الورقة التالية")}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={papers.stop}>
            {tr("إغلاق")}
          </Button>
        </div>
      )}
    </section>
  );
}

const say = (n: ReadingNote) =>
  tr(
    n.text,
    n.vars &&
      Object.fromEntries(
        Object.entries(n.vars).map(([k, v]) => [k, typeof v === "number" ? dz(v) : v]),
      ),
  );

/** What to look at before saving, above the form. */
export function PaperNotes({ papers, form }: { papers: Papers; form: InvoiceForm }) {
  const notes = papers.paper?.notes ?? [];
  const { name, account } = kindOf(form);
  return (
    <section className="space-y-2 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold">
          {notes.length ? (
            <TriangleAlert className="h-5 w-5 shrink-0 text-warning" aria-hidden />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
          )}
          {notes.length
            ? tr("قرأنا الورقة. راجع هذه النقاط قبل الحفظ:")
            : tr("قرأنا الورقة ومجموعها صحيح. قارنها بعينك ثم احفظ.")}
        </h2>
        {counter(papers) && (
          <span className="text-sm text-muted-foreground">{counter(papers)}</span>
        )}
      </div>
      {notes.length > 0 && (
        <ul className="list-disc space-y-1 ps-5">
          {notes.map((n) => (
            <li key={n.text}>{say(n)}</li>
          ))}
        </ul>
      )}
      {papers.paper?.kindRead && (
        <p className="text-sm text-muted-foreground">
          {tr("طبيعة العملية حسب الورقة: {{v0}}، حساب {{v1}}.", { v0: tr(name), v1: account })}
        </p>
      )}
    </section>
  );
}

/** The paper itself, beside the form on a wide screen and above it on a phone. */
export function PaperView({ pages }: { pages: string[] }) {
  const [big, setBig] = useState(false);
  return (
    <figure className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <figcaption className="text-sm font-medium">{tr("الورقة")}</figcaption>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-pressed={big}
          onClick={() => setBig(!big)}
        >
          {big ? <ZoomOut aria-hidden /> : <ZoomIn aria-hidden />}
          {big ? tr("صغّر") : tr("كبّر")}
        </Button>
      </div>
      <div dir="ltr" className="max-h-[22rem] overflow-auto xl:max-h-[78vh]" tabIndex={0}>
        {pages.map((src, i) => (
          <img
            key={i}
            src={src}
            alt={tr("صفحة {{v0}} من الورقة", { v0: i + 1 })}
            className={cn("max-w-none border-b last:border-b-0", big ? "w-[220%]" : "w-full")}
          />
        ))}
      </div>
    </figure>
  );
}
