import { describe, expect, it } from "vitest";
import { entriesFile, fingerprint, journalOf } from "@/lib/audit-file";
import type { BookEntry } from "@/lib/books.functions";

const entry = (source: string | null, codes: [string, number, number][]): BookEntry => ({
  id: "x",
  date: "2027-01-05",
  reference: "F;1",
  description: '=Facture "spéciale"',
  source,
  lines: codes.map(([account_code, debit, credit]) => ({
    account_code,
    debit,
    credit,
    label: null,
  })),
});

describe("the digital copy of the entries", () => {
  it("names the journal from the source and its accounts", () => {
    expect(
      journalOf(
        entry("invoice", [
          ["411", 1, 0],
          ["700", 0, 1],
        ]),
      ),
    ).toBe("VE");
    expect(
      journalOf(
        entry("invoice", [
          ["380", 1, 0],
          ["401", 0, 1],
        ]),
      ),
    ).toBe("AC");
    expect(
      journalOf(
        entry("payment", [
          ["53", 1, 0],
          ["411", 0, 1],
        ]),
      ),
    ).toBe("CA");
    expect(
      journalOf(
        entry("payment", [
          ["512", 1, 0],
          ["411", 0, 1],
        ]),
      ),
    ).toBe("BQ");
    expect(journalOf(entry("payroll", []))).toBe("PA");
    expect(journalOf(entry(null, []))).toBe("OD");
  });
  it("writes one safe line for each movement, and adds up", () => {
    const f = entriesFile(
      [
        entry("invoice", [
          ["411", 119.5, 0],
          ["700", 0, 119.5],
        ]),
      ],
      new Map([["411", "Clients"]]),
      new Map([["2027-01", "2027-02-03T10:00:00Z"]]),
    );
    const lines = f.text.split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe(
      `1;VE;05/01/2027;"F;1";411;Clients;"'=Facture ""spéciale""";119,50;0,00;03/02/2027`,
    );
    expect(f).toMatchObject({ entries: 1, debit: 119.5, credit: 119.5 });
  });
  it("gives a file its own fingerprint", async () => {
    expect(await fingerprint("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
