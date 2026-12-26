import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ACCOUNT_TYPES, SUBTYPE_HINTS, SUBTYPES, type AccountType } from "@/lib/account-types";
import { dz } from "@/lib/dz";
import { DEFAULT_SETTINGS, isPaid, limitsOn, planOf } from "@/lib/plans";
import { publicPrices } from "@/lib/subscription.functions";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export function usePrices() {
  const pricesFn = useTypedServerFn(publicPrices);
  return useQuery({
    queryKey: ["public-prices"],
    queryFn: () => pricesFn(),
    staleTime: 10 * 60_000,
  }).data;
}

/** The kind of account, with what it opens and what it costs, said before choosing. */
export function AccountChooser({
  type,
  subtype,
  onChange,
}: {
  type: AccountType;
  subtype: string;
  onChange: (type: AccountType, subtype: string) => void;
}) {
  const { t } = useTranslation();
  const settings = usePrices() ?? DEFAULT_SETTINGS;
  const plan = planOf(type, subtype);
  const several = SUBTYPES[type].length > 1;
  return (
    <div className="space-y-2">
      <div className={several ? "grid grid-cols-2 gap-3" : undefined}>
        <div>
          <Label htmlFor="account-type">{t("auth.accountType")}</Label>
          <Select
            value={type}
            onValueChange={(v) => onChange(v as AccountType, SUBTYPES[v as AccountType][0])}
          >
            <SelectTrigger id="account-type" className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACCOUNT_TYPES.map((a) => (
                <SelectItem key={a} value={a}>
                  {t(`accounts.${a}.title`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {several && (
          <div>
            <Label htmlFor="account-subtype">{t("auth.accountSubtype")}</Label>
            {/* The list sends an empty value when its choices are replaced: it is not a choice. */}
            <Select key={type} value={subtype} onValueChange={(v) => v && onChange(type, v)}>
              <SelectTrigger id="account-subtype" className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUBTYPES[type].map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`accounts.subtypes.${s}`, { defaultValue: s })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <p aria-live="polite" className="rounded-lg bg-muted/60 p-3 text-sm">
        {tr(SUBTYPE_HINTS[subtype] ?? "")}
        <span className="mt-1 block font-medium">
          {!isPaid(plan)
            ? tr("حساب مجاني.")
            : limitsOn(settings)
              ? tr("14 يوماً مجاناً، ثم {{v0}} دج في الشهر أو الباقة المجانية.", {
                  v0: dz(settings.prices[plan]),
                })
              : tr("مجاني الآن. نُعلمك قبل بداية الاشتراكات.")}
        </span>
      </p>
    </div>
  );
}
