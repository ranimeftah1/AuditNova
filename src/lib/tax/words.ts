/** Amounts in words: an invoice states its total in figures and in letters. */

const FR_UNITS =
  "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf".split(
    " ",
  );
const FR_TENS =
  "_ _ vingt trente quarante cinquante soixante soixante quatre-vingt quatre-vingt".split(" ");

function frBelow100(n: number): string {
  if (n < 20) return FR_UNITS[n];
  const ten = Math.floor(n / 10);
  // 70 and 90 go on from the ten before: soixante-quinze, quatre-vingt-seize.
  const rest = ten === 7 || ten === 9 ? n - (ten - 1) * 10 : n % 10;
  if (rest === 0) return ten === 8 ? "quatre-vingts" : FR_TENS[ten];
  if ((rest === 1 && ten < 8) || n === 71) return `${FR_TENS[ten]} et ${FR_UNITS[rest]}`;
  return `${FR_TENS[ten]}-${FR_UNITS[rest]}`;
}

function frBelow1000(n: number, last: boolean): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const head =
    hundreds === 0
      ? ""
      : hundreds === 1
        ? "cent"
        : `${FR_UNITS[hundreds]} cent${rest === 0 && last ? "s" : ""}`;
  const tail = rest === 0 ? "" : frBelow100(rest);
  // "quatre-vingts" loses its s before "mille".
  return [head, last ? tail : tail.replace(/quatre-vingts$/, "quatre-vingt")]
    .filter(Boolean)
    .join(" ");
}

export function frenchWords(n: number): string {
  if (n === 0) return FR_UNITS[0];
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const thousands = Math.floor((n % 1e6) / 1e3);
  const units = n % 1e3;
  if (billions) parts.push(`${frBelow1000(billions, true)} milliard${billions > 1 ? "s" : ""}`);
  if (millions) parts.push(`${frBelow1000(millions, true)} million${millions > 1 ? "s" : ""}`);
  if (thousands) parts.push(thousands === 1 ? "mille" : `${frBelow1000(thousands, false)} mille`);
  if (units) parts.push(frBelow1000(units, true));
  return parts.join(" ");
}

const AR_UNITS = "_ واحد اثنان ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة عشرة".split(" ");
const AR_TENS = "_ _ عشرون ثلاثون أربعون خمسون ستون سبعون ثمانون تسعون".split(" ");
const AR_HUNDREDS = "_ مائة مائتان ثلاثمائة أربعمائة خمسمائة ستمائة سبعمائة ثمانمائة تسعمائة".split(
  " ",
);

function arBelow1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(AR_HUNDREDS[h]);
  if (rest > 0 && rest <= 10) parts.push(AR_UNITS[rest]);
  else if (rest === 11) parts.push("أحد عشر");
  else if (rest === 12) parts.push("اثنا عشر");
  else if (rest > 12 && rest < 20) parts.push(`${AR_UNITS[rest - 10]} عشر`);
  else if (rest >= 20) {
    if (rest % 10) parts.push(AR_UNITS[rest % 10]);
    parts.push(AR_TENS[Math.floor(rest / 10)]);
  }
  return parts.join(" و");
}

/** "three thousands", "eleven thousand": the counted word follows its number in Arabic. */
function arScale(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  const rest = n % 100;
  const word = rest >= 3 && rest <= 10 ? few : rest >= 11 ? many : one;
  // مائة، مائتان: the last word before the scale is shortened (مائتا ألف).
  return `${arBelow1000(n).replace(/مائتان$/, "مائتا")} ${word}`;
}

export function arabicWords(n: number): string {
  if (n === 0) return "صفر";
  const parts: string[] = [];
  const billions = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const thousands = Math.floor((n % 1e6) / 1e3);
  const units = n % 1e3;
  if (billions) parts.push(arScale(billions, "مليار", "ملياران", "ملايير", "ملياراً"));
  if (millions) parts.push(arScale(millions, "مليون", "مليونان", "ملايين", "مليوناً"));
  if (thousands) parts.push(arScale(thousands, "ألف", "ألفان", "آلاف", "ألفاً"));
  if (units) parts.push(arBelow1000(units));
  return parts.join(" و");
}

const split = (amount: number) => {
  const cents = Math.round(amount * 100);
  return { dinars: Math.floor(cents / 100), centimes: cents % 100 };
};

/** "douze mille cinq cents dinars algériens et cinquante centimes" */
export function amountInFrench(amount: number): string {
  const { dinars, centimes } = split(amount);
  const of = dinars >= 1e6 && dinars % 1e6 === 0 ? "de " : "";
  const main = `${frenchWords(dinars)} ${of}dinar${dinars > 1 ? "s" : ""} algérien${dinars > 1 ? "s" : ""}`;
  return centimes ? `${main} et ${frenchWords(centimes)} centime${centimes > 1 ? "s" : ""}` : main;
}

/** The common form on Algerian papers: the number, then "دينار جزائري". */
export function amountInArabic(amount: number): string {
  const { dinars, centimes } = split(amount);
  const main = `${arabicWords(dinars)} دينار جزائري`;
  return centimes ? `${main} و${arabicWords(centimes)} سنتيم` : main;
}
