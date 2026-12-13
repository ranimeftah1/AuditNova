import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { acceptTerms, getMyConsent } from "@/lib/privacy.functions";
import { tr } from "@/lib/tr";

/**
 * Accounts that have not accepted the current terms (Google sign-ups, accounts
 * created before the terms existed, or after a new version) accept them once here.
 */
export function ConsentGate() {
  const qc = useQueryClient();
  const consentFn = useServerFn(getMyConsent);
  const acceptFn = useServerFn(acceptTerms);
  const consent = useQuery({ queryKey: ["my-consent"], queryFn: () => consentFn() });
  const [checked, setChecked] = useState(false);
  const accept = useMutation({
    mutationFn: () => acceptFn(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-consent"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const open = Boolean(consent.data && !consent.data.upToDate);
  return (
    <AlertDialog open={open}>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("شروط الاستخدام وسياسة الخصوصية")}</AlertDialogTitle>
          <AlertDialogDescription>
            {tr(
              "قبل المتابعة، اطّلع على كيفية حماية معطياتك واستعمالها، ووافق على الشروط لتستمر في استعمال المنصة.",
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-start gap-2.5">
          <Checkbox
            id="gate-consent"
            checked={checked}
            onCheckedChange={(v) => setChecked(v === true)}
            className="mt-0.5"
          />
          <Label htmlFor="gate-consent" className="text-sm font-normal leading-relaxed">
            {tr("قرأت وأوافق على")}{" "}
            <Link to="/terms" target="_blank" className="text-primary underline underline-offset-2">
              {tr("شروط الاستخدام")}
            </Link>{" "}
            {tr("وعلى")}{" "}
            <Link
              to="/privacy"
              target="_blank"
              className="text-primary underline underline-offset-2"
            >
              {tr("سياسة الخصوصية")}
            </Link>
          </Label>
        </div>
        <AlertDialogFooter>
          <Button disabled={!checked || accept.isPending} onClick={() => accept.mutate()}>
            {accept.isPending && <Loader2 className="me-1.5 h-4 w-4 animate-spin" />}
            {tr("أوافق وأتابع")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
