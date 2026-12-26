/** What the database answers when a month is closed, said to the person who tried. */
export const MONTH_CLOSED =
  "هذا الشهر مقفل في المحاسبة، فلا يتغيّر ما فيه. صاحب الملف يعيد فتحه من صفحة «المحاسبة SCF».";

export function dbFail(message: string): never {
  throw new Error(message.includes("month_closed:") ? MONTH_CLOSED : message);
}
