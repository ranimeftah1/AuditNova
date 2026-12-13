# Phase 2b — Enter it once: invoices and payslips feed the G50 and the books

Approved by the project owner on 2026-12-13 ("ديرو").

## Intent

A company (or its delegated accountant) enters each invoice and each payslip once.
The platform then fills the monthly G50, writes the SCF journal entries and shows the
trial balance from that same data. This makes the home page's step 2 ("أدخل معطياتك مرة
واحدة… تتحدث تلقائياً") true, and lets the startup.dz label committee see the unified-hub
principle work end to end: one invoice → its effect on the G50 → its effect on the balance.

The owner asked for "a practical, innovative touch for Algerian practice". That touch is:
TVA credit carried from month to month (précompte) and the G50 settlement entry written
into the books, with a check that the G50 and the books agree.

## Goals

1. Saving an invoice writes its SCF journal entry; editing it rewrites the entry; deleting
   it removes the entry. Accounts follow the Algerian SCF:
   - sale: D 411 (TTC) / C 700 goods, 701 finished products or 706 services (HT) / C 4457 (TVA)
   - purchase: D 380 goods, 381 raw materials or 604 services (HT) / D 4456 (TVA) / C 401 (TTC)
   The invoice gets a "nature" choice (goods / products-materials / services), default goods.
2. Payslips of a month produce one monthly payroll entry, rewritten whenever a slip of that
   month changes: D 631 gross, D 635 employer CNAS / C 421 net, C 431 both CNAS shares,
   C 442 IRG withheld.
3. Opening a G50 month with no saved declaration fills it from that month's invoices
   (grouped by TVA rate and direction, marked "from invoices") and payslips (one line per
   slip, marked "from payroll"). Manual lines stay allowed and are marked as manual.
4. A saved declaration whose source data changed since shows "Update from invoices and
   payroll" with the difference in DA.
5. TVA credit: when deductible TVA (plus credit brought forward) exceeds collected TVA, the
   difference is carried to the next month and pre-filled there as "crédit de TVA reporté".
6. When a G50 is validated (company save, or company approval of an accountant draft) its
   TVA settlement entry is written: D 4457 collected / C 4456 deductible / C 44567 credit
   used / C 44551 TVA to pay, or D 44567 new credit. A draft or rejected G50 has no entry.
7. Agreement check on the G50 page: TVA collected/deductible of the declaration compared
   with the month's invoices; a difference (manual lines, missing invoices) is shown in DA.
8. SCF page: a button that generates entries for invoices and payslips saved before this
   phase; generated entries are marked "auto" and cannot be edited there (edit the source).
9. Existing charts of accounts get the new SCF accounts added (old ones kept, old manual
   entries untouched).

## Non-goals

Payments and collections (512/53 entries), G50 payment entry, IBS/TLS entries, stock
movements (30/600), credit notes, Jibaya'tic XML export, per-line invoice nature.

## Anti-goals

- Totals of a G50 or an entry that silently disagree with the invoices they came from.
- An accountant's action that validates a G50 or writes its settlement entry.
- Any change to the existing tax math (IRG, CNAS, TVA rates) beyond the credit carry.

## Constraints

- Works for the company itself and for a delegated accountant (phase 2a `resolveOwner`,
  RLS `has_client_access`).
- Every write that touches an entry and its lines is atomic (one SQL function call).
- Production DB migration and merge only with the owner's explicit approval.
- Arabic UI with fr/en translations through `tr()` / `ui.json`.

## Approaches considered

- **A. Import buttons only** (pull on demand). Simple, but the books are only right when
  someone remembers to press a button; does not make step 2 true.
- **B. Entry builders in TypeScript + one atomic SQL function to replace an entry by its
  source** (chosen). Accounting rules live in pure, unit-tested functions; the database
  guarantees each replace is all-or-nothing; works the same for owner and accountant.
- **C. Everything in database triggers.** Atomic with the source row, but duplicates the
  accounting rules in plpgsql, harder to test and to read for future contributors.

B was picked (builder's call, the owner handed over the how). Risk of B: the invoice save
succeeds and the entry write fails → the agreement check and the generate button recover it.

## Builder's calls

- Entry key: new column `source_key` on `scf_journal_entries` with a unique index on
  (user_id, source_type, source_key). Keys: invoice id, `YYYY-MM` for payroll and G50.
- SQL function `replace_source_entry(p_owner, p_source_type, p_source_key, p_entry jsonb,
  p_lines jsonb)` — SECURITY INVOKER (RLS applies), checks balance, deletes then inserts.
  `delete_source_entry` for removal.
- G50 TVA date = invoice date (simplification, stated in the page help).
- The G50 line schema gains an optional `source` ("invoices" | "payroll" | "manual").
- `G50Input` gains optional `tvaCreditCarried`; `G50Result.tva` gains `creditCarried` and
  `creditToCarry`; net TVA due = max(0, collected − deductible − carried).
