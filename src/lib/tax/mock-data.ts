import type { G50Input } from "./calculations";

export const MOCK_COMPANY = {
  legal_name: "شركة النجمة للخدمات الرقمية SARL",
  trade_name: "Star Digital",
  nif: "0123456789012345",
  nis: "98765432109876",
  rc: "16/00-1234567B24",
  ai: "16001234567",
  address: "حي الأعمال، الجزائر العاصمة",
  wilaya_code: 16,
  contact_phone: "0550123456",
  contact_email: "contact@stardigital.dz",
};

export const MOCK_G50_INPUT = (): G50Input => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  return {
    year,
    month,
    tvaLines: [
      { label: "مبيعات خدمات (19%)", baseHt: 2_500_000, rateKey: "standard", type: "collectee" },
      { label: "مبيعات منتجات (9%)", baseHt: 800_000, rateKey: "reduced", type: "collectee" },
      { label: "مشتريات معدات (19%)", baseHt: 450_000, rateKey: "standard", type: "deductible" },
      {
        label: "مشتريات مواد مستهلكة (19%)",
        baseHt: 120_000,
        rateKey: "standard",
        type: "deductible",
      },
    ],
    payrollLines: [
      { employeeName: "أحمد بن علي", matricule: "EMP-001", grossSalary: 85_000 },
      { employeeName: "فاطمة مرزوق", matricule: "EMP-002", grossSalary: 72_000 },
      { employeeName: "كريم حمداني", matricule: "EMP-003", grossSalary: 95_000 },
      { employeeName: "سارة بوزيان", matricule: "EMP-004", grossSalary: 68_000 },
    ],
    tlsActivity: "none",
    tlsBase: 0,
    ibsRegime: "standard",
    ibsBase: 3_300_000,
    previousIbsAnnual: 858_000,
  };
};

export const MOCK_INVOICE = {
  invoice_number: "FAC-2026-0042",
  invoice_date: new Date().toISOString().slice(0, 10),
  buyer_name: "مؤسسة الأمل للتجارة",
  buyer_nif: "0987654321098765",
  buyer_address: "وهران، حي السلام",
  lines: [
    {
      description: "تطوير موقع إلكتروني",
      quantity: 1,
      unitPrice: 350_000,
      tvaRateKey: "standard" as const,
    },
    {
      description: "استضافة سنوية",
      quantity: 1,
      unitPrice: 45_000,
      tvaRateKey: "standard" as const,
    },
    {
      description: "تدريب فريق (9%)",
      quantity: 2,
      unitPrice: 25_000,
      tvaRateKey: "reduced" as const,
    },
  ],
};

export const MOCK_PAYROLL = {
  period_year: new Date().getFullYear(),
  period_month: new Date().getMonth() + 1,
  employee_name: "أحمد بن علي",
  matricule: "EMP-001",
  gross_salary: 85_000,
  days_worked: 26,
  hire_date: "2022-03-15",
  job_title: "مطور Full-Stack",
};
