import { describe, expect, it } from "vitest";
import {
  amountOf,
  dayOf,
  formOfReading,
  parseReading,
  readingShape,
  type InvoiceReading,
} from "@/lib/invoice-reading";

const me = { legal_name: "SARL El Amel Emballage", nif: "001612345678901" };
const at = { today: "2026-12-26", nextNumber: "2026-0005" };
const answer = {
  is_invoice: true,
  number: "F-1187",
  date: "12/10/2026",
  due_date: "2026-11-12",
  payment: "cheque",
  kind: "products",
  seller: {
    name: "Papeterie de la Mitidja",
    nif: "0009 1234 5678 901",
    rc: "09/00-55 B 12",
    nis: null,
    address: "Blida",
  },
  buyer: { name: "EL AMEL EMBALLAGE", nif: null, rc: null, nis: null, address: null },
  lines: [
    {
      description: "Papier kraft",
      quantity: "40",
      unit_price: "2 500,00",
      tva_percent: 19,
      total: "100 000,00",
    },
  ],
  total_ht: "100 000,00",
  total_tva: "19.000,00",
  stamp_duty: null,
  total_to_pay: "119,000.00",
};
const read = (a: object = answer) => parseReading(JSON.stringify(a)) as InvoiceReading;
const texts = (r: InvoiceReading, who: typeof me | null = me) =>
  formOfReading(r, who, at).notes.map((n) => n.text);

describe("amounts and days as they are written here", () => {
  it("reads every way of writing an amount", () => {
    const cases: [unknown, number | null][] = [
      ["12 500,00", 12500],
      ["12.500,00", 12500],
      ["12,500.00", 12500],
      ["12500", 12500],
      ["1.250.000", 1250000],
      ["2,5", 2.5],
      ["0,125 kg", 0.125],
      ["12,500", 12500],
      ["٣٥٠٫٥٠ دج", 350.5],
      [19, 19],
      ["", null],
      [null, null],
      ["—", null],
    ];
    for (const [raw, n] of cases) expect(amountOf(raw), String(raw)).toBe(n);
  });
  it("reads the day first, and refuses a day that does not exist", () => {
    expect(dayOf("05/10/2026")).toBe("2026-10-05");
    expect(dayOf("5-1-26")).toBe("2026-01-05");
    expect(dayOf("2026-10-05")).toBe("2026-10-05");
    expect(dayOf("31/02/2026")).toBeNull();
    expect(dayOf("octobre")).toBeNull();
  });
});

describe("the answer of the model", () => {
  it("is found inside a code block or between sentences", () => {
    const wrapped = "Here it is:\n```json\n" + JSON.stringify(answer) + "\n```\nDone.";
    expect(parseReading(wrapped)?.number).toBe("F-1187");
  });
  it("gives nothing when there is nothing", () => {
    expect(parseReading("I cannot read this picture.")).toBeNull();
    expect(parseReading('{"is_invoice": false, "lines": []}')).toBeNull();
    expect(parseReading("{ broken")).toBeNull();
  });
  it("the shape asked for names every field", () => {
    const shape = readingShape() as { required: string[]; properties: object };
    expect(shape.required).toEqual(Object.keys(shape.properties));
  });
});

describe("the form to confirm", () => {
  it("a purchase, recognised by the company's name on the buyer's side", () => {
    const { form, notes } = formOfReading(read(), me, at);
    expect(notes).toEqual([]);
    expect(form).toMatchObject({
      invoice_type: "purchase",
      nature: "products",
      invoice_number: "F-1187",
      invoice_date: "2026-10-12",
      due_date: "2026-11-12",
      payment_method: "cheque",
      party_name: "Papeterie de la Mitidja",
      party_address: "Blida",
      lines: [
        { description: "Papier kraft", quantity: 40, unitPrice: 2500, tvaRateKey: "standard" },
      ],
    });
  });
  it("a sale, recognised by the tax number", () => {
    const r = read({
      ...answer,
      seller: { ...answer.seller, name: "Autre nom", nif: "0016 1234 5678 901" },
      buyer: { ...answer.buyer, name: "Superette Baraka" },
    });
    expect(formOfReading(r, me, at).form).toMatchObject({
      invoice_type: "sale",
      party_name: "Superette Baraka",
    });
  });
  it("says when the company is on neither side", () => {
    const r = read({ ...answer, buyer: { ...answer.buyer, name: "Quelqu'un" } });
    expect(texts(r)[0]).toContain("لم نجد اسم مؤسستك");
    expect(texts(read(), null)[0]).toContain("لم نجد اسم مؤسستك");
  });
  it("says when the lines do not give the printed total", () => {
    const r = read({ ...answer, total_ht: 110000 });
    const n = formOfReading(r, me, at).notes[0];
    expect(n.vars).toEqual({ v0: 100000, v1: 110000 });
  });
  it("one line for the whole when the lines are unreadable", () => {
    const { form, notes } = formOfReading(read({ ...answer, lines: [] }), me, at);
    expect(form.lines).toEqual([
      { description: "", quantity: 1, unitPrice: 100000, tvaRateKey: "standard" },
    ]);
    expect(notes[0].text).toContain("سطر واحد");
  });
  it("finds the rate of a line without one from the totals of the paper", () => {
    const r = read({
      ...answer,
      lines: [
        { description: "Livres", quantity: 1, unit_price: 100000, tva_percent: null, total: null },
      ],
      total_tva: 9000,
    });
    expect(formOfReading(r, me, at).form.lines[0].tvaRateKey).toBe("reduced");
  });
  it("keeps the price after the discount when the line totals give the printed total", () => {
    const line = {
      description: "Cartons",
      quantity: 10,
      unit_price: 1000,
      tva_percent: 19,
      total: 9000,
    };
    const r = read({ ...answer, lines: [line], total_ht: 9000, total_tva: 1710 });
    const { form, notes } = formOfReading(r, me, at);
    expect(form.lines[0]).toMatchObject({ quantity: 10, unitPrice: 900 });
    expect(notes.map((n) => n.text)).toEqual([expect.stringContaining("تخفيض")]);
  });
  it("rent is rent when bought, and a service when sold", () => {
    expect(formOfReading(read({ ...answer, kind: "rent" }), me, at).form.nature).toBe("rent");
    const sold = read({
      ...answer,
      kind: "rent",
      seller: { ...answer.seller, name: "El Amel Emballage" },
      buyer: { ...answer.buyer, name: "Autre" },
    });
    expect(formOfReading(sold, me, at).form.nature).toBe("services");
  });
  it("notices the same paper read twice", () => {
    const known = [
      { type: "purchase", number: "f 1187", party: "PAPETERIE DE LA MITIDJA", nif: null },
    ];
    expect(formOfReading(read(), me, { ...at, known }).notes[0].text).toContain("مسجّلة من قبل");
    const other = [{ ...known[0], party: "Autre" }];
    expect(formOfReading(read(), me, { ...at, known: other }).notes).toEqual([]);
  });
  it("never keeps a due date before the invoice, nor hides a date in the future", () => {
    const r = read({ ...answer, date: "2027-02-01", due_date: "2026-11-12" });
    expect(formOfReading(r, me, at).form.due_date).toBe("");
    expect(texts(r).some((t) => t.includes("المستقبل"))).toBe(true);
  });
});
