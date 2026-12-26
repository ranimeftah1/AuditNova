import { useEffect, useState } from "react";
import { getAccount, type Account } from "@/lib/session";

/** The signed-in account; null until it is read. */
export function useAccount(): Account | null {
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    let gone = false;
    void getAccount().then((a) => {
      if (!gone) setAccount(a);
    });
    return () => {
      gone = true;
    };
  }, []);
  return account;
}
