import { dbFail } from "@/lib/tax/db-error";

/** The database gives at most this many rows at a time. */
const SIZE = 1000;

/** Every row of a question, however many there are: a sum over part of them would be wrong. */
export async function allRows<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += SIZE) {
    const { data, error } = await read(from, from + SIZE - 1);
    if (error) dbFail(error.message);
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < SIZE) return out;
  }
}
