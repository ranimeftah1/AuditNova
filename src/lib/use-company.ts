import { useQuery } from "@tanstack/react-query";
import type { Company } from "@/components/invoices/model";
import { useOwnerArg } from "@/lib/acting-client";
import { getCompany } from "@/lib/enterprise.functions";
import { TRAINING_CARD } from "@/lib/student/training";
import { isTrainingMode } from "@/lib/training-mode";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

/**
 * The card of the company whose file is open: mine, or the client's. A student
 * works for an invented company, whose card is written in the code.
 */
export function useCompany(): Company {
  const ownerArg = useOwnerArg();
  const readFn = useTypedServerFn(getCompany);
  const { data } = useQuery({
    queryKey: ["company", ownerArg.ownerId ?? "me"],
    queryFn: () => readFn(ownerArg),
  });
  if (!data) return undefined;
  if (data.company || !isTrainingMode()) return data.company;
  const card = {
    ...TRAINING_CARD,
    legal_name: tr(TRAINING_CARD.legal_name),
    activity: tr(TRAINING_CARD.activity),
    address: tr(TRAINING_CARD.address),
  };
  return card as unknown as Company;
}
