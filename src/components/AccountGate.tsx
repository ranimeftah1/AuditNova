import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { AccountChooser } from "@/components/plans/AccountChooser";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SUBTYPES, type AccountType } from "@/lib/account-types";
import { getMyConsent } from "@/lib/privacy.functions";
import { clearAccountCache, type Account } from "@/lib/session";
import { chooseAccountKind } from "@/lib/subscription.functions";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

/**
 * Accounts created with Google arrive without a kind: a student would land in a
 * company's dashboard. They choose it here, once, after the terms.
 */
export function AccountGate({ account }: { account: Account | null }) {
  const consentFn = useTypedServerFn(getMyConsent);
  const consent = useQuery({ queryKey: ["my-consent"], queryFn: () => consentFn() });
  const chooseFn = useTypedServerFn(chooseAccountKind);
  const [type, setType] = useState<AccountType>("academic");
  const [subtype, setSubtype] = useState(SUBTYPES.academic[0]);
  const choose = useMutation({
    mutationFn: () => chooseFn({ type, subtype }),
    onSuccess: () => {
      clearAccountCache();
      window.location.assign("/dashboard");
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const open = Boolean(
    account?.profile &&
    !account.profile.account_subtype &&
    !account.isAdmin &&
    consent.data?.upToDate,
  );
  return (
    <AlertDialog open={open}>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("من أنت؟")}</AlertDialogTitle>
          <AlertDialogDescription>
            {tr("نفتح لك الصفحات التي تناسبك. تختار مرة واحدة.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AccountChooser
          type={type}
          subtype={subtype}
          onChange={(t, s) => {
            setType(t);
            setSubtype(s);
          }}
        />
        <AlertDialogFooter>
          <Button disabled={choose.isPending} onClick={() => choose.mutate()}>
            {choose.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {tr("افتح حسابي")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
