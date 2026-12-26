/** How the points of a slide fill it: sizes, pairs and columns. Pure, so it is easy to test. */

/**
 * "4 300" typed with a plain space reads "300 4" inside Arabic text. A no-break
 * space keeps the two groups as one number.
 */
export const joinDigits = (text: string) => text.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0");

const SIZES = [30, 28, 26, 24, 22, 20, 18, 16];
const LINE = 1.25;
const POINTS_PER_INCH = 72;

/** The largest type that fits the box, and the space that spreads the points over it. */
export function fitPoints(points: string[], width: number, height: number) {
  const room = height * POINTS_PER_INCH;
  const heightAt = (size: number) => {
    // A letter takes a little under half its size, Arabic and Latin alike.
    const perLine = Math.max(8, Math.floor((width * POINTS_PER_INCH - 24) / (size * 0.47)));
    const lines = points.reduce((n, p) => n + Math.max(1, Math.ceil(p.length / perLine)), 0);
    return lines * size * LINE;
  };
  const gaps = Math.max(1, points.length - 1);
  const size = SIZES.find((s) => heightAt(s) + gaps * 8 <= room) ?? SIZES[SIZES.length - 1];
  const spare = Math.max(0, room - heightAt(size));
  return { size, after: Math.round(Math.min(34, Math.max(6, spare / (points.length + 1)))) };
}

export type Pair = { label: string; value: string };

/** "الاستثمار: 2 000 000 دج" → its name and its figure. */
export function splitPoint(point: string): Pair | null {
  const at = point.search(/[:：]/);
  if (at < 1 || at > 48) return null;
  const value = point.slice(at + 1).trim();
  return value ? { label: point.slice(0, at).trim(), value } : null;
}

/** Every point as a pair, or null when one of them is a plain sentence. */
export function allPairs(points: string[], maxValue = 40): Pair[] | null {
  const pairs = points.map(splitPoint);
  return pairs.length > 1 && pairs.every((p): p is Pair => p !== null && p.value.length <= maxValue)
    ? pairs
    : null;
}

/** Pairs that share a name go in one column: "لمن: …", "لمن: …", "كيف نربح: …". */
export function columnsOf(points: string[]): { label: string; items: string[] }[] | null {
  const pairs = points.map(splitPoint);
  if (!pairs.every((p): p is Pair => p !== null)) return null;
  const columns: { label: string; items: string[] }[] = [];
  for (const { label, value } of pairs) {
    const column = columns.find((c) => c.label === label);
    if (column) column.items.push(value);
    else columns.push({ label, items: [value] });
  }
  return columns.length >= 2 && columns.length <= 3 ? columns : null;
}
