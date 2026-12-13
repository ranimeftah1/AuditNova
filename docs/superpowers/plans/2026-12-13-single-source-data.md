# Single source of data (phase 2b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Invoices and payslips, entered once, write their SCF entries and fill the monthly G50; a validated G50 writes its TVA settlement entry and carries TVA credit to the next month.

**Architecture:** Accounting rules are pure TypeScript builders (`src/lib/tax/journal.ts`, unit-tested). Server functions call one atomic SQL function `replace_source_entry` that swaps the entry of a source (invoice id, payroll month, G50 month). Pages read derived data through two new server functions.

**Tech Stack:** TanStack Start server functions, Supabase (Postgres RLS, plpgsql), zod v4, React Query, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-single-source-data-design.md`

## Global Constraints

- SCF accounts: sale D 411 / C 700 goods, 701 products, 706 services / C 4457; purchase D 380 goods, 381 raw materials, 604 services / D 4456 / C 401; payroll D 631, D 635 / C 421, C 431, C 442; G50 D 4457 / C 4456 / C 44567 (credit used) / C 44551, or D 44567 (new credit).
- Net TVA due = max(0, collected − deductible − carried credit); credit to carry = max(0, −(collected − deductible − carried)).
- Only a validated G50 has a settlement entry; draft/rejected → none.
- Every entry is balanced to 0.01 DA; amounts rounded with `roundDzd`.
- Works with `ownerId` (delegated accountant) exactly like the existing functions (`resolveOwner`).
- UI text in Arabic through `tr()`, fr/en added to `src/locales/ui.json`.
- No production migration or merge without the owner's explicit yes.

## Review Focus

- Invoice with only exempt (0%) lines → entry has no 4457/4456 line (no zero lines); test in Task 1.
- Moving an invoice to another month or changing it from sale to purchase → old entry replaced, both G50 months see the change; test in Task 1 (builder keyed by id) and browser check in Task 6.
- Deleting the last payslip of a month → the payroll entry of that month disappears; test in Task 3 SQL/fake check.
- G50 month with credit from a month that has no saved declaration → carried credit 0, not an error; test in Task 1 (`creditFromPrevious(null) === 0`).
- Accountant saving a G50 (draft) → no settlement entry; company approval → entry written; test in Task 3.

---

### Task 1: Pure builders and TVA credit carry

**Files:**
- Create: `src/lib/tax/journal.ts`
- Modify: `src/lib/tax/calculations.ts` (G50Input `tvaCreditCarried?: number`; `G50Result.tva.creditCarried`, `creditToCarry`; TvaLineInput/PayrollInput `source?: "invoices" | "payroll" | "manual"`; remove `suggestJournalEntry`)
- Modify: `src/lib/tax/constants.ts` (SCF_DEFAULT_ACCOUNTS with the new accounts, `INVOICE_NATURES`)
- Test: `src/lib/tax/journal.test.ts`, extend `calculations.test.ts`

**Interfaces (produces):**
- `type InvoiceNature = "goods" | "products" | "services"`
- `type EntryLine = { account_code: string; label: string; debit: number; credit: number }`
- `type BuiltEntry = { entry_date: string; reference: string; description: string; lines: EntryLine[] }`
- `buildInvoiceEntry(inv: { invoice_number; invoice_date; invoice_type: "sale"|"purchase"; nature: InvoiceNature; counterparty: string; totals: InvoiceTotals }): BuiltEntry`
- `buildPayrollMonthEntry(year, month, slips: {gross_salary, cnas_employee, cnas_employer, irg, net_salary}[]): BuiltEntry | null` (null when no slips)
- `buildG50SettlementEntry(year, month, tva: G50Result["tva"]): BuiltEntry | null` (null when all amounts are 0)
- `deriveG50Sources(invoices, slips): { tvaLines: TvaLineInput[]; payrollLines: PayrollInput[]; invoiceTva: { collectee: number; deductible: number } }` — TVA lines grouped by (type, rate), label e.g. "مبيعات الشهر — 19%", `source: "invoices"`; one payroll line per slip, `source: "payroll"`.
- `creditFromPrevious(computed: unknown): number` — reads `tva.creditToCarry` safely, 0 otherwise.
- `isBalanced(lines: EntryLine[]): boolean`

- [ ] Step 1: tests — sale goods 100 000 HT 19% → D411 119 000 / C700 100 000 / C4457 19 000; purchase services → D604, D4456, C401; exempt-only → no TVA line; payroll 2 slips sums and balanced; G50 net due → C44551; credit case (collectee 10 000, deductible 30 000, carried 5 000) → D44567 25 000 and `creditToCarry` 25 000; `calcG50` with carried 5 000 lowers `totalDue`; `deriveG50Sources` groups two 19% sales into one line; `creditFromPrevious(null) === 0`.
- [ ] Step 2: run `npx vitest run` → fail.
- [ ] Step 3: implement.
- [ ] Step 4: run → pass. Commit.

### Task 2: Database migration

**Files:** Create `supabase/migrations/20261213160000_single_source.sql`; regenerate `src/integrations/supabase/types.ts`, `supabase/setup.sql`.

- `tax_invoices.nature TEXT NOT NULL DEFAULT 'goods' CHECK (nature IN ('goods','products','services'))`
- `scf_journal_entries.source_key TEXT`, unique index `(user_id, source_type, source_key) WHERE source_key IS NOT NULL`
- `replace_source_entry(p_owner uuid, p_source_type text, p_source_key text, p_source_id uuid, p_entry jsonb, p_lines jsonb) RETURNS uuid` — SECURITY INVOKER; raise when debit ≠ credit (> 0.01); delete existing by key; insert entry and lines; when `p_lines` is empty only delete and return null.
- `add_scf_accounts(p_owner uuid)` not needed: one-off INSERT … ON CONFLICT DO NOTHING of the new accounts for every user that already has a chart.
- [ ] Local: run migrations, SQL test as owner, as active accountant (works), as stranger (fails by RLS), unbalanced (raises). Commit.

### Task 3: Server functions

**Files:** Modify `src/lib/tax.functions.ts`, `src/lib/client-access.functions.ts`, `src/lib/demo.functions.ts`.

- `syncInvoiceEntry(ctx, owner, invoiceRow)`, `syncPayrollMonth(ctx, owner, year, month)`, `syncG50Entry(ctx, owner, declarationRow)` helpers calling the RPC.
- Call them after upsertInvoice (old month too), deleteInvoice, upsertPayrollSlip (old and new month), deletePayrollSlip, saveG50Declaration, decideG50Approval (approve → write, reject → delete).
- New `getG50Month({year, month, ownerId?})` → `{ declaration, sources: deriveG50Sources(...), tvaCreditCarried }`.
- New `generateEntriesFromData({ownerId?})` → `{ invoices: n, months: m }`.
- `listJournalEntries` returns `source_type`; `getScfBalance` returns label and totals.
- Demo seed: generate entries after seeding.
- [ ] tsc + build green. Commit.

### Task 4: Invoices page

Type (sale/purchase), nature, counterparty labels by type, edit existing invoice (pencil → form, "فاتورة جديدة" reset), entry preview from `buildInvoiceEntry`, list shows type badge. Commit.

### Task 5: G50 page

Load month via `getG50Month` on period change and from the saved list; badges "من الفواتير"/"من الأجور"/manual; banner "تحديث من الفواتير والأجور" with DA difference when the saved lines differ from sources; carried-credit line (editable number) and credit-to-carry card; agreement check vs invoices; note on settlement entry after validation. Commit.

### Task 6: SCF page, translations, verification

SCF: trial balance table with labels, totals row and "متوازن" badge; journal shows lines and "آلي" badge with source; button "توليد القيود من الفواتير والأجور السابقة". Translations. Fake backend: `rpc/replace_source_entry`, journal embed, `getG50Month` data. Playwright scenario: sale + purchase invoice → G50 filled and matching → SCF balanced; screenshots. Commit, push, PR.
