import { useEffect, useRef } from "react";
import { getAccount } from "@/lib/session";
import { TRAINING_PERIOD } from "@/lib/student/training";

/** A student works on the month of the training company, not on today's. */
export function useTrainingStart(open: (year: number, month: number) => void) {
  const fn = useRef(open);
  fn.current = open;
  useEffect(() => {
    void getAccount().then((a) => {
      if (a?.profile?.account_type === "academic") {
        fn.current(TRAINING_PERIOD.year, TRAINING_PERIOD.month);
      }
    });
  }, []);
}
