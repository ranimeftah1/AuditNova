import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { isStudent } from "@/lib/academic-access";
import { useActingClient, useOwnerArg } from "@/lib/acting-client";
import { digestLines, isEmptyDigest } from "@/lib/file-digest";
import { getFileDigest } from "@/lib/file-digest.functions";
import { getAccount } from "@/lib/session";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

/** Whose figures a question can carry: my company's, my training company's, or the client's whose file is open. */
function useFileName(): string | null {
  const client = useActingClient();
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => {
    void getAccount().then((a) => {
      const p = a?.profile;
      if (p?.account_type === "enterprise") setMine(tr("أرقام مؤسستي"));
      else if (p?.account_type === "academic" && isStudent(p.account_subtype)) {
        setMine(tr("أرقام مؤسستي التدريبية"));
      }
    });
  }, []);
  return client ? tr("أرقام ملف {{v0}}", { v0: client.name }) : mine;
}

/** Joins the totals of a file to the questions, and shows them word for word. */
export function FileSwitch({ on, set }: { on: boolean; set: (on: boolean) => void }) {
  const ownerArg = useOwnerArg();
  const name = useFileName();
  const readFn = useTypedServerFn(getFileDigest);
  const { data, error } = useQuery({
    queryKey: ["file-digest", ownerArg.ownerId ?? "me"],
    queryFn: () => readFn(ownerArg),
    enabled: on && name !== null,
  });
  if (!name) return null;
  return (
    <div className="mb-2 rounded-lg border bg-card px-3 py-2 text-sm">
      <div className="flex items-center gap-3">
        <Switch id="with-file" checked={on} onCheckedChange={set} />
        <Label htmlFor="with-file" className="min-w-0 flex-1 cursor-pointer leading-snug">
          {tr("أرفق بسؤالي {{v0}}", { v0: name })}
          <span className="block font-normal text-muted-foreground">
            {tr("مجاميع فقط، بلا أسماء ولا أرقام فواتير.")}
          </span>
        </Label>
      </div>
      {on && error && (
        <p role="alert" className="mt-2 text-destructive">
          {tr((error as Error).message)}
        </p>
      )}
      {on && data && (
        <details className="mt-2 border-t pt-2">
          <summary className="cursor-pointer font-medium text-primary">
            {isEmptyDigest(data)
              ? tr("ملفك فارغ: سجّل فواتيرك أولاً ليجيب عن أرقامك.")
              : tr("شاهد ما يُرسل إلى Google Gemini")}
          </summary>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-muted-foreground">
            {digestLines(data, (text, vars) => tr(text, vars)).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
