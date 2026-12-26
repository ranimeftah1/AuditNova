import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { sendContactMessage } from "@/lib/contact.functions";
import {
  CONTACT_LIMITS,
  CONTACT_NOT_SENT,
  contactProblems,
  type ContactField,
} from "@/lib/contact-rules";
import { currentLang, tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — AuditNova" },
      { name: "description", content: "Get in touch with the AuditNova team." },
      { property: "og:title", content: "Contact AuditNova" },
      { property: "og:description", content: "We're here to help." },
    ],
    links: [{ rel: "canonical", href: "/contact" }],
  }),
  component: ContactPage,
});

/** Our own messages are in Arabic; anything else (network, server) is said in plain words. */
const whyNotSent = (e: Error) => tr(/[؀-ۿ]/.test(e.message) ? e.message : CONTACT_NOT_SENT);

const EMPTY: Record<ContactField, string> = { name: "", email: "", message: "" };

function ContactPage() {
  const { t } = useTranslation();
  const sendFn = useTypedServerFn(sendContactMessage);
  const [values, setValues] = useState(EMPTY);
  const [website, setWebsite] = useState("");
  const [wrong, setWrong] = useState<ContactField[]>([]);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);

  const send = useMutation({
    mutationFn: () => sendFn({ ...values, website, locale: currentLang() }),
    onSuccess: () => {
      setSentTo(values.email.trim());
      setValues(EMPTY);
    },
  });

  useEffect(() => {
    if (sentTo) sentRef.current?.focus();
  }, [sentTo]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (send.isPending) return;
    const problems = contactProblems(values);
    setWrong(problems);
    if (problems.length) {
      formRef.current?.querySelector<HTMLElement>(`#${problems[0]}`)?.focus();
      return;
    }
    send.mutate();
  };

  /** What a field needs: its value, its message, and when to check it. */
  const field = (name: ContactField) => ({
    id: name,
    name,
    value: values[name],
    maxLength: CONTACT_LIMITS[name].max,
    className: "mt-1",
    "aria-required": true,
    "aria-invalid": wrong.includes(name),
    "aria-describedby": wrong.includes(name) ? `${name}-error` : undefined,
    onChange: (e: { target: { value: string } }) => {
      const next = { ...values, [name]: e.target.value };
      setValues(next);
      // While typing, only take away a message that is no longer true.
      if (wrong.includes(name) && !contactProblems(next).includes(name)) {
        setWrong(wrong.filter((w) => w !== name));
      }
    },
    onBlur: () => {
      if (values[name].trim() && contactProblems(values).includes(name) && !wrong.includes(name)) {
        setWrong([...wrong, name]);
      }
    },
  });
  const problem = (name: ContactField) =>
    wrong.includes(name) && (
      <p id={`${name}-error`} className="mt-1 text-sm text-destructive">
        {t(`contact.${name}Error`)}
      </p>
    );

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 container mx-auto px-4 py-16 max-w-xl">
        {sentTo ? (
          <div className="rounded-xl border bg-card p-8 text-center" role="status">
            <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
            <h1 ref={sentRef} tabIndex={-1} className="mt-4 text-2xl font-bold outline-none">
              {t("contact.sent")}
            </h1>
            <p className="mt-2 text-muted-foreground break-words">
              {t("contact.sentBody", { email: sentTo, interpolation: { escapeValue: false } })}
            </p>
            <Button variant="outline" className="mt-6" onClick={() => setSentTo(null)}>
              {t("contact.again")}
            </Button>
          </div>
        ) : (
          <>
            <h1 className="text-4xl font-bold text-center">{t("contact.title")}</h1>
            <p className="mt-3 text-center text-muted-foreground">{t("contact.subtitle")}</p>
            <form ref={formRef} className="relative mt-10 space-y-4" noValidate onSubmit={submit}>
              <div>
                <Label htmlFor="name">{t("contact.name")}</Label>
                <Input {...field("name")} autoComplete="name" />
                {problem("name")}
              </div>
              <div>
                <Label htmlFor="email">{t("contact.email")}</Label>
                <Input {...field("email")} type="email" autoComplete="email" dir="ltr" />
                {problem("email")}
              </div>
              <div>
                <Label htmlFor="message">{t("contact.message")}</Label>
                <Textarea {...field("message")} rows={6} />
                {problem("message")}
              </div>
              {/* Out of sight and out of the tab order: only robots fill it. */}
              <div className="absolute h-px w-px overflow-hidden opacity-0" aria-hidden>
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>
              {send.isError && (
                <div
                  role="alert"
                  className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
                >
                  <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" aria-hidden />
                  <div>
                    <p className="font-medium">{t("contact.notSent")}</p>
                    <p className="text-muted-foreground">{whyNotSent(send.error)}</p>
                  </div>
                </div>
              )}
              <Button type="submit" className="w-full" disabled={send.isPending}>
                {send.isPending && <Loader2 className="animate-spin" aria-hidden />}
                {send.isPending ? t("contact.sending") : t("contact.send")}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {t("contact.privacy")}{" "}
                <Link to="/privacy" className="underline underline-offset-2">
                  {t("contact.privacyLink")}
                </Link>
              </p>
            </form>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
