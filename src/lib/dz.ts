/** Figures stay left to right inside Arabic. */
export const ltr = (text: string) => `\u2066${text}\u2069`;

/** 12 500 or 12 500,50: grouped by three, two decimals only when there are some. */
export const num = (n: number) =>
  // Zero has no sign: "-0" is how a computer writes "nothing taken away".
  (n || 0).toLocaleString("fr-DZ", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });

/** An amount as it is written inside a sentence. */
export const dz = (n: number) => ltr(num(n));
