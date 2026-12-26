import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin.functions";
import {
  calcG50,
  calcInvoiceTotals,
  calcPayrollLine,
  type InvoiceLineInput,
} from "@/lib/tax/calculations";
import { MOCK_G50_INPUT } from "@/lib/tax/mock-data";
import { SCF_DEFAULT_ACCOUNTS } from "@/lib/tax/constants";
import { deriveG50Sources } from "@/lib/tax/journal";
import { syncAllEntries } from "@/lib/journal-sync";

/**
 * Demo accounts for presentations (the platform video, the label committee).
 *
 * Six fictional accounts, one per role, filled with realistic Algerian data so
 * no screen is empty. They are created and removed only from the admin panel,
 * all share one password the admin chooses, and their addresses use the
 * reserved example.com domain, so they can never belong to a real person.
 */

const DEMO_ACCOUNTS = [
  {
    key: "startup",
    email: "nakhla.demo@example.com",
    first_name: "أمين",
    last_name: "بن سالم",
    account_type: "enterprise",
    account_subtype: "Startup",
    label: "مؤسسة ناشئة «نخلة تك» (فواتير، أجور، مستندات، طلب مستثمر)",
  },
  {
    key: "accountant",
    email: "comptable.demo@example.com",
    first_name: "سمير",
    last_name: "حدّاد",
    account_type: "professional",
    account_subtype: "Accountant",
    label: "محاسب معتمد",
  },
  {
    key: "professor",
    email: "prof.demo@example.com",
    first_name: "نادية",
    last_name: "بوزيد",
    account_type: "academic",
    account_subtype: "Professor",
    label: "أستاذة جامعية",
  },
  {
    key: "student",
    email: "etudiant.demo@example.com",
    first_name: "يوسف",
    last_name: "مرابط",
    account_type: "academic",
    account_subtype: "Student",
    label: "طالب (تسجيل مقبول وشهادة)",
  },
  {
    key: "student2",
    email: "etudiante.demo@example.com",
    first_name: "سارة",
    last_name: "قاسمي",
    account_type: "academic",
    account_subtype: "Student",
    label: "طالبة (طلب تسجيل في الانتظار)",
  },
  {
    key: "investor",
    email: "investisseur.demo@example.com",
    first_name: "كريم",
    last_name: "عيساوي",
    account_type: "investor",
    account_subtype: "Investor",
    label: "مستثمر (3 فرص، عناية واجبة، محفظة)",
  },
] as const;

type DemoKey = (typeof DEMO_ACCOUNTS)[number]["key"];

const BISKRA = 7;
const COMPANY = {
  legal_name: "SARL Nakhla Tech",
  trade_name: "نخلة تك",
  nif: "002607000000000",
  nis: "002607000000000",
  rc: "07/00-0000000B25",
  ai: "07000000000",
  address: "حي 1000 مسكن، بسكرة",
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function check(error: { message: string } | null, step: string) {
  if (error) throw new Error(`${step}: ${error.message}`);
}

async function findDemoUsers() {
  const db = await admin();
  const emails: string[] = DEMO_ACCOUNTS.map((a) => a.email);
  const { data, error } = await db.from("profiles").select("id,email").in("email", emails);
  check(error, "قراءة الحسابات التجريبية");
  return data ?? [];
}

/** Which demo accounts exist right now. */
export const adminDemoStatus = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const existing = await findDemoUsers();
    const present = new Set(existing.map((p) => p.email));
    return DEMO_ACCOUNTS.map((a) => ({
      key: a.key,
      email: a.email,
      label: a.label,
      exists: present.has(a.email),
    }));
  });

/** Create the six demo accounts and fill them with data. */
export const adminSeedDemo = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ password: z.string().min(8).max(72) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    if ((await findDemoUsers()).length > 0) {
      throw new Error("الحسابات التجريبية موجودة من قبل. احذفها أولاً ثم أعد إنشاءها.");
    }

    const ids = {} as Record<DemoKey, string>;
    for (const a of DEMO_ACCOUNTS) {
      const { data: created, error } = await db.auth.admin.createUser({
        email: a.email,
        password: data.password,
        email_confirm: true,
        user_metadata: {
          first_name: a.first_name,
          last_name: a.last_name,
          account_type: a.account_type,
          account_subtype: a.account_subtype,
          wilaya_code: String(BISKRA),
          locale: "ar",
        },
      });
      check(error, `إنشاء الحساب ${a.email}`);
      ids[a.key] = created.user!.id;
    }

    try {
      const startup = await seedStartup(ids.startup);
      await seedAccountant(ids.accountant, ids.startup);
      await seedStartupDocuments(ids.startup, ids.accountant, startup);
      await seedAcademic(ids.professor, ids.student, ids.student2);
      await seedInvestor(ids.investor, ids.startup, startup);
      await seedCommunity(ids);
    } catch (e) {
      // Leave nothing half-made: remove the accounts (their rows go with them).
      await removeDemo().catch(() => undefined);
      throw e;
    }
    return { created: DEMO_ACCOUNTS.length };
  });

/** Delete the demo accounts and everything they own. */
export const adminDeleteDemo = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .handler(async () => ({ deleted: await removeDemo() }));

async function removeDemo() {
  const db = await admin();
  const users = await findDemoUsers();
  const ids = users.map((u) => u.id);
  if (!ids.length) return 0;
  // Files in the documents bucket are not removed with the user.
  for (const id of ids) {
    const { data: files } = await db.storage.from("documents").list(id, { limit: 100 });
    if (files?.length) {
      await db.storage.from("documents").remove(files.map((f) => `${id}/${f.name}`));
    }
  }
  // Courses only lose their instructor when the user goes: remove them first.
  const { error: coursesErr } = await db.from("lms_courses").delete().in("instructor_id", ids);
  check(coursesErr, "حذف دورات العرض");
  for (const id of ids) {
    const { error } = await db.auth.admin.deleteUser(id);
    check(error, "حذف حساب تجريبي");
  }
  return ids.length;
}

// ---------------------------------------------------------------- startup

type StartupSeed = { listingId: string };

async function seedStartup(userId: string): Promise<StartupSeed> {
  const db = await admin();

  check(
    (
      await db.from("companies").insert({
        user_id: userId,
        legal_name: COMPANY.legal_name,
        trade_name: COMPANY.trade_name,
        nif: COMPANY.nif,
        nis: COMPANY.nis,
        rc: COMPANY.rc,
        ai: COMPANY.ai,
        sector: "الفلاحة الذكية (AgriTech)",
        stage: "Seed",
        wilaya_code: BISKRA,
        address: COMPANY.address,
        founded_year: 2025,
        employees_count: 6,
        contact_email: "nakhla.demo@example.com",
        description:
          "حلول رقمية لتتبّع جودة التمور وتسويقها من الواحة إلى المصدّر: حساسات للمخازن، وتطبيق للفلاحين، ولوحة تتبّع للمصدّرين.",
      })
    ).error,
    "بطاقة المؤسسة",
  );

  type Inv = {
    number: string;
    date: string;
    type: "sale" | "purchase";
    party: string;
    partyNif: string;
    lines: InvoiceLineInput[];
  };
  const invoices: Inv[] = [
    {
      number: "FV-2026-041",
      date: "2026-11-04",
      type: "sale",
      party: "مؤسسة الواحات للتصدير",
      partyNif: "000107000000001",
      lines: [
        {
          description: "اشتراك سنوي في منصة تتبّع الجودة",
          quantity: 1,
          unitPrice: 480000,
          tvaRateKey: "standard",
        },
        {
          description: "تركيب حساسات مخزن التبريد",
          quantity: 6,
          unitPrice: 25000,
          tvaRateKey: "standard",
        },
      ],
    },
    {
      number: "FV-2026-042",
      date: "2026-11-12",
      type: "sale",
      party: "تعاونية طولقة الفلاحية",
      partyNif: "000107000000002",
      lines: [
        {
          description: "تكوين الفلاحين على التطبيق (يومان)",
          quantity: 2,
          unitPrice: 35000,
          tvaRateKey: "standard",
        },
      ],
    },
    {
      number: "FV-2026-043",
      date: "2026-11-25",
      type: "sale",
      party: "شركة دقلة نور للتوزيع",
      partyNif: "000107000000003",
      lines: [
        {
          description: "ترخيص لوحة التتبّع للمصدّرين (6 أشهر)",
          quantity: 1,
          unitPrice: 210000,
          tvaRateKey: "standard",
        },
      ],
    },
    {
      number: "FA-2026-118",
      date: "2026-11-08",
      type: "purchase",
      party: "مورد المعدات الإلكترونية",
      partyNif: "000116000000004",
      lines: [
        {
          description: "حساسات حرارة ورطوبة",
          quantity: 20,
          unitPrice: 6500,
          tvaRateKey: "standard",
        },
      ],
    },
    {
      number: "FA-2026-119",
      date: "2026-11-20",
      type: "purchase",
      party: "مزوّد الاستضافة السحابية",
      partyNif: "000116000000005",
      lines: [
        {
          description: "استضافة الخوادم لشهر نوفمبر",
          quantity: 1,
          unitPrice: 42000,
          tvaRateKey: "standard",
        },
      ],
    },
  ];
  const self = { name: COMPANY.legal_name, nif: COMPANY.nif, address: COMPANY.address };
  check(
    (
      await db.from("tax_invoices").insert(
        invoices.map((i) => {
          const isSale = i.type === "sale";
          return {
            user_id: userId,
            invoice_number: i.number,
            invoice_date: i.date,
            invoice_type: i.type,
            // Subscriptions, training and hosting are services; the sensors are goods.
            nature: isSale || i.number === "FA-2026-119" ? "services" : "goods",
            seller_name: isSale ? self.name : i.party,
            seller_nif: isSale ? self.nif : i.partyNif,
            seller_nis: isSale ? COMPANY.nis : null,
            seller_rc: isSale ? COMPANY.rc : null,
            seller_ai: isSale ? COMPANY.ai : null,
            seller_address: isSale ? self.address : "بسكرة",
            buyer_name: isSale ? i.party : self.name,
            buyer_nif: isSale ? i.partyNif : self.nif,
            buyer_address: isSale ? "بسكرة" : self.address,
            lines: i.lines as never,
            totals: calcInvoiceTotals(i.lines) as never,
          };
        }),
      )
    ).error,
    "الفواتير",
  );

  const staff = [
    { name: "أمين بن سالم", job: "المدير العام", gross: 120000, hire: "2025-03-01" },
    { name: "هاجر لعريبي", job: "مطوّرة تطبيقات", gross: 85000, hire: "2025-05-15" },
    { name: "رضا شنّوف", job: "تقني تركيب", gross: 55000, hire: "2025-09-01" },
  ];
  check(
    (
      await db.from("payroll_slips").insert(
        staff.map((s, i) => {
          const c = calcPayrollLine({
            employeeName: s.name,
            matricule: `NT-00${i + 1}`,
            grossSalary: s.gross,
            daysWorked: 22,
          });
          return {
            user_id: userId,
            period_year: 2026,
            period_month: 11,
            employee_name: s.name,
            matricule: `NT-00${i + 1}`,
            job_title: s.job,
            hire_date: s.hire,
            days_worked: 22,
            gross_salary: c.grossSalary,
            cnas_employee: c.cnasEmployee,
            cnas_employer: c.cnasEmployer,
            irg: c.irg,
            net_salary: c.netSalary,
            employer_name: COMPANY.legal_name,
            employer_nif: COMPANY.nif,
            employer_address: COMPANY.address,
          };
        }),
      )
    ).error,
    "كشوف الأجور",
  );

  // Chart of accounts and the entries written from the invoices and payslips above.
  check(
    (
      await db.from("scf_accounts").insert(
        SCF_DEFAULT_ACCOUNTS.map((a) => ({
          user_id: userId,
          code: a.code,
          label: a.label,
          class_num: a.class,
          is_system: true,
        })),
      )
    ).error,
    "المخطط المحاسبي",
  );
  await syncAllEntries(db, userId);

  const { data: listing, error: listingErr } = await db
    .from("company_listings")
    .insert({
      user_id: userId,
      company_name: "نخلة تك — Nakhla Tech",
      sector: "الفلاحة الذكية (AgriTech)",
      stage: "Seed",
      wilaya_code: BISKRA,
      ticket_size_dzd: 15_000_000,
      valuation_dzd: 90_000_000,
      revenue_dzd: 4_800_000,
      employees_count: 6,
      founded_year: 2025,
      description:
        "نبحث عن 15 مليون دج لتوسيع شبكة الحساسات إلى 40 مخزن تبريد في بسكرة والوادي، وإطلاق خدمة شهادة الجودة للمصدّرين.",
      tags: ["تمور", "IoT", "تصدير", "بسكرة"],
      is_published: true,
      status: "open",
    })
    .select("id")
    .single();
  check(listingErr, "عرض الاستثمار");
  return { listingId: listing!.id };
}

// ------------------------------------------------------------- accountant

async function seedAccountant(userId: string, startupId: string) {
  const db = await admin();
  const { data: clients, error } = await db
    .from("pro_clients")
    .insert([
      {
        user_id: userId,
        full_name: "أمين بن سالم",
        company: "نخلة تك (SARL Nakhla Tech)",
        email: "nakhla.demo@example.com",
        sector: "الفلاحة الذكية",
        wilaya_code: BISKRA,
        status: "active",
        notes: "مؤسسة ناشئة: مسك المحاسبة، التصريحات الشهرية G50، ملف لابل Startup.",
      },
      {
        user_id: userId,
        full_name: "ليلى منصوري",
        company: "مخبزة الزيبان",
        sector: "صناعة غذائية",
        wilaya_code: BISKRA,
        status: "active",
      },
      {
        user_id: userId,
        full_name: "عبد الحق زروقي",
        company: "زروقي للنقل",
        sector: "نقل البضائع",
        wilaya_code: BISKRA,
        status: "prospect",
      },
    ])
    .select("id,company");
  check(error, "زبائن المحاسب");
  const nakhla = clients!.find((c) => c.company?.startsWith("نخلة"))!.id;
  const bakery = clients!.find((c) => c.company === "مخبزة الزيبان")!.id;

  check(
    (
      await db.from("pro_engagements").insert([
        {
          user_id: userId,
          client_id: nakhla,
          title: "تدقيق حسابات السنة المالية 2026",
          engagement_type: "تدقيق",
          status: "active",
          start_date: "2026-11-15",
          end_date: "2027-02-28",
          fee_dzd: 180000,
          progress: 60,
          description: "مراجعة الفواتير وكشوف الأجور وتحضير القوائم المالية SCF.",
        },
        {
          user_id: userId,
          client_id: bakery,
          title: "مسك المحاسبة الشهرية",
          engagement_type: "محاسبة",
          status: "active",
          start_date: "2026-01-01",
          fee_dzd: 25000,
          progress: 90,
        },
      ])
    ).error,
    "مهام المحاسب",
  );

  check(
    (
      await db.from("pro_appointments").insert([
        {
          user_id: userId,
          client_id: nakhla,
          title: "مراجعة تصريح G50 لشهر نوفمبر",
          scheduled_at: "2026-12-15T09:30:00+01:00",
          duration_minutes: 45,
          location: "مكتب بسكرة",
          status: "scheduled",
        },
        {
          user_id: userId,
          client_id: bakery,
          title: "إقفال حسابات السنة",
          scheduled_at: "2026-12-18T14:00:00+01:00",
          duration_minutes: 60,
          location: "عن بعد",
          status: "scheduled",
        },
      ])
    ).error,
    "مواعيد المحاسب",
  );

  check(
    (
      await db.from("direct_messages").insert({
        sender_id: userId,
        recipient_id: startupId,
        body: "صباح الخير أمين، حضّرت مسودة تصريح G50 لشهر نوفمبر. نراجعها معاً يوم 15 ديسمبر على الساعة 9:30.",
      })
    ).error,
    "رسالة المحاسب",
  );
  check(
    (
      await db.from("notifications").insert({
        user_id: startupId,
        title: "رسالة جديدة من محاسبك",
        body: "سمير حدّاد: مسودة تصريح G50 لشهر نوفمبر جاهزة للمراجعة.",
        type: "info",
        link: "/dashboard/messages",
      })
    ).error,
    "إشعار المؤسسة",
  );

  await seedDelegation(userId, startupId);
}

/**
 * The company has given its accountant access to its file: he prepared the
 * November G50 and sent it for approval; it waits on the company's
 * "My accountant" page, with the change log filled in.
 */
async function seedDelegation(accountantId: string, startupId: string) {
  const db = await admin();
  const accountant = DEMO_ACCOUNTS.find((a) => a.key === "accountant")!;
  check(
    (
      await db.from("client_access").insert({
        enterprise_id: startupId,
        professional_id: accountantId,
        invite_email: accountant.email,
        status: "active",
        accepted_at: new Date(Date.now() - 20 * 864e5).toISOString(),
      })
    ).error,
    "صلاحية المحاسب",
  );

  // The accountant's draft is built from the company's November invoices and payslips.
  const [{ data: invoices }, { data: slips }] = await Promise.all([
    db
      .from("tax_invoices")
      .select("invoice_type, totals")
      .eq("user_id", startupId)
      .gte("invoice_date", "2026-11-01")
      .lte("invoice_date", "2026-11-30"),
    db
      .from("payroll_slips")
      .select("employee_name, matricule, gross_salary, days_worked")
      .eq("user_id", startupId)
      .eq("period_year", 2026)
      .eq("period_month", 11),
  ]);
  const sources = deriveG50Sources(invoices ?? [], slips ?? []);
  const input = {
    ...MOCK_G50_INPUT(),
    year: 2026,
    month: 11,
    tvaLines: sources.tvaLines,
    payrollLines: sources.payrollLines,
  };
  const result = calcG50(input);
  const { data: g50, error } = await db
    .from("g50_declarations")
    .insert({
      user_id: startupId,
      period_year: 2026,
      period_month: 11,
      status: "draft",
      input_data: input,
      computed_data: result,
      total_due: result.totalDue,
      deadline_date: result.deadline,
      prepared_by: accountantId,
      approval_status: "requested",
    })
    .select("id")
    .single();
  check(error, "تصريح G50 للموافقة");

  const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
  check(
    (
      await db.from("activity_log").insert([
        {
          owner_id: startupId,
          actor_id: startupId,
          entity: "tax_invoices",
          action: "insert",
          summary: "FV-2026-043",
          created_at: ago(70),
        },
        {
          owner_id: startupId,
          actor_id: accountantId,
          entity: "g50_declarations",
          entity_id: g50!.id,
          action: "insert",
          summary: "G50 2026-11",
          created_at: ago(26),
        },
        {
          owner_id: startupId,
          actor_id: accountantId,
          entity: "g50_declarations",
          entity_id: g50!.id,
          action: "request",
          summary: "G50 2026-11",
          created_at: ago(25),
        },
      ])
    ).error,
    "سجل التغييرات",
  );
  check(
    (
      await db.from("notifications").insert({
        user_id: startupId,
        title: "تصريح G50 2026-11 بانتظار موافقتك",
        body: "حضّره سمير حدّاد. راجعه ووافق عليه أو أعده للتعديل.",
        type: "info",
        link: "/dashboard/accountant",
      })
    ).error,
    "إشعار الموافقة",
  );
}

// --------------------------------------------------------------- academic

async function seedAcademic(professorId: string, studentId: string, student2Id: string) {
  const db = await admin();
  const { data: course, error } = await db
    .from("lms_courses")
    .insert({
      slug: "demo-jibaya-asasiyat",
      title: "أساسيات الجباية الجزائرية للمؤسسات الناشئة",
      subtitle: "من الفاتورة إلى تصريح G50",
      description:
        "دورة تطبيقية تشرح الرسم على القيمة المضافة، والضريبة على الدخل الإجمالي للأجور، والتصريح الشهري G50، بأمثلة من مؤسسة ناشئة في بسكرة.",
      language: "ar",
      level: "beginner",
      category: "الجباية والمحاسبة",
      duration_minutes: 90,
      price_dzd: 0,
      is_published: true,
      instructor_id: professorId,
    })
    .select("id")
    .single();
  check(error, "الدورة");
  const courseId = course!.id;

  const { data: mod, error: modErr } = await db
    .from("lms_modules")
    .insert({ course_id: courseId, title: "الوحدة الأولى: الجباية اليومية للمؤسسة", position: 1 })
    .select("id")
    .single();
  check(modErr, "وحدة الدورة");

  const lessons = [
    {
      title: "الرسم على القيمة المضافة (TVA)",
      content_md:
        "## ما هو الرسم على القيمة المضافة؟\n\nضريبة على الاستهلاك تحصّلها المؤسسة من زبائنها وتدفعها للخزينة.\n\n- **المعدّل العادي:** 19%\n- **المعدّل المخفّض:** 9%\n\n**مثال:** فاتورة بمبلغ 100 000 دج خارج الرسم ← رسم 19 000 دج ← المجموع 119 000 دج.",
    },
    {
      title: "أجور العمال: CNAS و IRG",
      content_md:
        "## من الأجر الخام إلى الأجر الصافي\n\n1. اقتطاع اشتراك الضمان الاجتماعي للعامل (9%).\n2. حساب الضريبة على الدخل الإجمالي (IRG) حسب الجدول الشهري.\n3. الأجر الصافي = الأجر الخام − CNAS − IRG.",
    },
    {
      title: "التصريح الشهري G50",
      content_md:
        "## G50 خطوة بخطوة\n\nيجمع التصريح الرسم على القيمة المضافة الواجب دفعه، والضريبة المقتطعة من الأجور، والرسوم الأخرى، ويُودَع قبل اليوم 20 من الشهر الموالي.",
    },
  ];
  check(
    (
      await db.from("lms_lessons").insert(
        lessons.map((l, i) => ({
          module_id: mod!.id,
          title: l.title,
          content_md: l.content_md,
          duration_minutes: 30,
          position: i + 1,
          is_free_preview: i === 0,
        })),
      )
    ).error,
    "دروس الدورة",
  );

  const { data: quiz, error: quizErr } = await db
    .from("lms_quizzes")
    .insert({
      course_id: courseId,
      title: "اختبار نهاية الدورة",
      description: "ثلاثة أسئلة للتأكد من فهم الأساسيات.",
      pass_score: 60,
      time_limit_minutes: 10,
      source: "professor",
      created_by: professorId,
    })
    .select("id")
    .single();
  check(quizErr, "الاختبار");

  const questions = [
    {
      q: "ما هو المعدّل العادي للرسم على القيمة المضافة في الجزائر؟",
      choices: ["9%", "19%", "21%"],
      correct: 1,
    },
    {
      q: "متى يُودَع تصريح G50؟",
      choices: ["قبل اليوم 20 من الشهر الموالي", "مرة واحدة في السنة", "كل ثلاثة أشهر"],
      correct: 0,
    },
    {
      q: "الأجر الصافي يساوي:",
      choices: ["الأجر الخام + CNAS", "الأجر الخام − CNAS − IRG", "الأجر الخام − IRG فقط"],
      correct: 1,
    },
  ];
  for (const [i, item] of questions.entries()) {
    const { data: question, error: qErr } = await db
      .from("lms_quiz_questions")
      .insert({
        quiz_id: quiz!.id,
        question_text: item.q,
        question_type: "single",
        points: 1,
        position: i + 1,
      })
      .select("id")
      .single();
    check(qErr, "أسئلة الاختبار");
    check(
      (
        await db.from("lms_quiz_choices").insert(
          item.choices.map((c, j) => ({
            question_id: question!.id,
            choice_text: c,
            is_correct: j === item.correct,
            position: j + 1,
          })),
        )
      ).error,
      "أجوبة الاختبار",
    );
  }

  check(
    (
      await db.from("lms_enrollments").insert([
        {
          user_id: studentId,
          course_id: courseId,
          status: "approved",
          progress_pct: 100,
          completed_at: "2026-12-05T16:00:00+01:00",
        },
        { user_id: student2Id, course_id: courseId, status: "pending", progress_pct: 0 },
      ])
    ).error,
    "التسجيلات",
  );
  check(
    (
      await db.from("lms_certificates").insert({
        user_id: studentId,
        course_id: courseId,
        verification_code: `AN-DEMO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        issued_at: "2026-12-05T16:05:00+01:00",
      })
    ).error,
    "الشهادة",
  );
  check(
    (
      await db.from("notifications").insert({
        user_id: professorId,
        title: "طلب تسجيل جديد",
        body: "سارة قاسمي طلبت التسجيل في «أساسيات الجباية الجزائرية للمؤسسات الناشئة».",
        type: "info",
        link: "/dashboard/enrollments",
      })
    ).error,
    "إشعار الأستاذة",
  );
}

// -------------------------------------------------------------- documents

/** A one-page PDF with a few lines of Latin text, marked as a demo document. */
function demoPdf(lines: string[]) {
  const esc = (t: string) => t.replace(/[()\\]/g, "\\$&");
  const text = [
    "BT /F1 18 Tf 60 780 Td (AuditNova - DOCUMENT DE DEMONSTRATION) Tj ET",
    ...lines.map((l, i) => `BT /F1 12 Tf 60 ${740 - i * 22} Td (${esc(l)}) Tj ET`),
    "BT /F1 10 Tf 60 80 Td (Document fictif genere pour la presentation de la plateforme.) Tj ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

type SeedDoc = {
  key: string;
  title: string;
  category: "legal" | "tax" | "social" | "financial";
  expires_on?: string;
  lines: string[];
};

const STARTUP_DOCS: SeedDoc[] = [
  {
    key: "rc",
    title: "مستخرج السجل التجاري 2026",
    category: "legal",
    expires_on: "2027-03-31",
    lines: [
      "Extrait du registre de commerce",
      `Raison sociale: ${COMPANY.legal_name}`,
      `RC: ${COMPANY.rc}`,
      "Wilaya: Biskra",
    ],
  },
  {
    key: "nif",
    title: "بطاقة التعريف الجبائي NIF",
    category: "tax",
    lines: [
      "Carte d'identification fiscale",
      `Raison sociale: ${COMPANY.legal_name}`,
      `NIF: ${COMPANY.nif}`,
    ],
  },
  {
    key: "bilan",
    title: "ميزانية السنة المالية 2025",
    category: "financial",
    lines: [
      "Bilan exercice 2025 (SCF)",
      "Chiffre d'affaires: 2 900 000 DA",
      "Resultat net: -350 000 DA",
      "Total actif: 6 100 000 DA",
    ],
  },
  {
    key: "cnas",
    title: "شهادة أداء الاشتراكات CNAS",
    category: "social",
    expires_on: "2026-12-31",
    lines: [
      "Attestation de mise a jour CNAS",
      `Employeur: ${COMPANY.legal_name}`,
      "Effectif declare: 3 salaries",
    ],
  },
];

async function seedStartupDocuments(
  userId: string,
  accountantId: string,
  _startup: StartupSeed,
): Promise<void> {
  const db = await admin();
  const ids: Record<string, string> = {};
  for (const d of STARTUP_DOCS) {
    const path = `${userId}/demo-${d.key}.pdf`;
    const bytes = demoPdf(d.lines);
    const { error: upErr } = await db.storage
      .from("documents")
      .upload(path, bytes, { contentType: "application/pdf", upsert: true });
    check(upErr, `رفع ${d.title}`);
    const { data: row, error } = await db
      .from("documents")
      .insert({
        owner_id: userId,
        title: d.title,
        category: d.category,
        file_path: path,
        file_name: `${d.key}.pdf`,
        mime_type: "application/pdf",
        size_bytes: bytes.byteLength,
        expires_on: d.expires_on ?? null,
      })
      .select("id")
      .single();
    check(error, `تسجيل ${d.title}`);
    ids[d.key] = row!.id;
  }
  // The accountant already has the balance sheet: the vault in use between two roles.
  check(
    (
      await db.from("document_shares").insert({
        document_id: ids.bilan,
        owner_id: userId,
        shared_with: accountantId,
      })
    ).error,
    "مشاركة الميزانية",
  );
  DEMO_DOC_IDS.set(userId, ids);
}

/** Document ids of the startup, kept between seeding steps of one request. */
const DEMO_DOC_IDS = new Map<string, Record<string, string>>();

// --------------------------------------------------------------- investor

async function seedInvestor(investorId: string, startupId: string, startup: StartupSeed) {
  const db = await admin();
  const docs = DEMO_DOC_IDS.get(startupId) ?? {};
  DEMO_DOC_IDS.delete(startupId);

  const { data: opps, error } = await db
    .from("investment_opportunities")
    .insert([
      {
        user_id: investorId,
        company_name: "نخلة تك — Nakhla Tech",
        sector: "الفلاحة الذكية (AgriTech)",
        stage: "Seed",
        wilaya_code: BISKRA,
        ticket_size_dzd: 15_000_000,
        valuation_dzd: 90_000_000,
        revenue_dzd: 4_800_000,
        ebitda_dzd: -600_000,
        description: "تتبّع جودة التمور من المخزن إلى المصدّر.",
        notes: "فريق قوي ميدانياً، رقم أعمال في نمو، الخزينة تكفي 8 أشهر.",
        score_financial: 62,
        score_legal: 80,
        score_market: 85,
        score_risk: 60,
        score_team: 78,
        recommendation: "pending",
        status: "due_diligence",
        listing_id: startup.listingId,
        listing_owner_id: startupId,
      },
      {
        user_id: investorId,
        company_name: "رمال سولار",
        sector: "الطاقات المتجددة",
        stage: "Series A",
        wilaya_code: 30,
        ticket_size_dzd: 40_000_000,
        valuation_dzd: 320_000_000,
        revenue_dzd: 26_000_000,
        ebitda_dzd: 3_500_000,
        description: "تركيب وصيانة ألواح شمسية للمستثمرات الفلاحية في الجنوب.",
        score_financial: 74,
        score_legal: 70,
        score_market: 72,
        score_risk: 65,
        score_team: 68,
        recommendation: "hold",
        status: "screening",
      },
      {
        user_id: investorId,
        company_name: "شفاء ميد",
        sector: "الصحة الرقمية",
        stage: "Pre-seed",
        wilaya_code: 19,
        ticket_size_dzd: 6_000_000,
        valuation_dzd: 30_000_000,
        revenue_dzd: 900_000,
        ebitda_dzd: -1_200_000,
        description: "حجز المواعيد الطبية وملف المريض للعيادات الخاصة.",
        score_financial: 45,
        score_legal: 55,
        score_market: 80,
        score_risk: 50,
        score_team: 72,
        recommendation: "pending",
        status: "screening",
      },
    ])
    .select("id,company_name");
  check(error, "فرص المستثمر");
  const nakhlaOpp = opps!.find((o) => o.company_name.startsWith("نخلة"))!.id;

  // Due diligence on Nakhla Tech: some items done, one asked of the startup.
  const now = new Date().toISOString();
  check(
    (
      await db
        .from("document_shares")
        .insert(
          ["rc", "nif"]
            .filter((k) => docs[k])
            .map((k) => ({ document_id: docs[k], owner_id: startupId, shared_with: investorId })),
        )
    ).error,
    "مشاركة وثائق العناية الواجبة",
  );
  check(
    (
      await db.from("dd_items").insert([
        {
          investor_id: investorId,
          opportunity_id: nakhlaOpp,
          item_key: "rc",
          status: "verified",
          requested_from: startupId,
          requested_at: now,
          document_id: docs.rc ?? null,
        },
        {
          investor_id: investorId,
          opportunity_id: nakhlaOpp,
          item_key: "nif_nis",
          status: "received",
          requested_from: startupId,
          requested_at: now,
          document_id: docs.nif ?? null,
        },
        {
          investor_id: investorId,
          opportunity_id: nakhlaOpp,
          item_key: "bilans",
          status: "requested",
          requested_from: startupId,
          requested_at: now,
        },
        {
          investor_id: investorId,
          opportunity_id: nakhlaOpp,
          item_key: "label",
          status: "na",
          note: "المؤسسة لم تحصل على اللابل بعد، الملف قيد الإيداع.",
        },
        {
          investor_id: investorId,
          opportunity_id: nakhlaOpp,
          item_key: "debts",
          status: "issue",
          note: "قرض ANADE بقيمة 1,2 مليون دج لم يُذكر في العرض.",
        },
      ])
    ).error,
    "بنود العناية الواجبة",
  );
  check(
    (
      await db.from("notifications").insert({
        user_id: startupId,
        title: "طلب وثيقة من مستثمر",
        body: "كريم عيساوي يطلب «الميزانيات وجداول حسابات النتائج» في إطار دراسة ملفكم.",
        type: "info",
        link: "/dashboard/documents",
      })
    ).error,
    "إشعار طلب الوثيقة",
  );

  // Portfolio: one healthy investment with a year of follow-up, one needing attention.
  const { data: inv, error: invErr } = await db
    .from("portfolio_investments")
    .insert([
      {
        investor_id: investorId,
        company_name: "واحة داتا",
        sector: "البرمجيات للمؤسسات",
        invested_on: "2025-06-15",
        amount_dzd: 8_000_000,
        equity_pct: 12,
        entry_valuation_dzd: 66_000_000,
        current_valuation_dzd: 95_000_000,
        status: "active",
        notes: "برنامج تسيير المخزون للموزعين في الجنوب الشرقي.",
      },
      {
        investor_id: investorId,
        company_name: "تريكو الزيبان",
        sector: "النسيج",
        invested_on: "2025-02-01",
        amount_dzd: 5_000_000,
        equity_pct: 15,
        entry_valuation_dzd: 33_000_000,
        current_valuation_dzd: 28_000_000,
        status: "active",
        notes: "ورشة خياطة ألبسة العمل، تأخر في تسليم طلبية كبيرة.",
      },
    ])
    .select("id,company_name");
  check(invErr, "استثمارات المحفظة");
  const wahat = inv!.find((i) => i.company_name === "واحة داتا")!.id;
  const triko = inv!.find((i) => i.company_name === "تريكو الزيبان")!.id;
  const quarter = (
    investment_id: string,
    period_end: string,
    revenue: number,
    ebitda: number,
    cash: number,
    employees: number,
    health: "green" | "amber" | "red",
    note: string | null = null,
  ) => ({
    investment_id,
    investor_id: investorId,
    period_end,
    revenue_dzd: revenue,
    ebitda_dzd: ebitda,
    cash_dzd: cash,
    employees,
    health,
    note,
  });
  check(
    (
      await db
        .from("portfolio_updates")
        .insert([
          quarter(wahat, "2025-09-30", 2_100_000, -300_000, 6_900_000, 7, "green"),
          quarter(wahat, "2025-12-31", 2_800_000, -100_000, 6_100_000, 8, "green"),
          quarter(
            wahat,
            "2026-03-31",
            3_400_000,
            200_000,
            5_800_000,
            9,
            "green",
            "أول ربح تشغيلي.",
          ),
          quarter(wahat, "2026-06-30", 4_100_000, 450_000, 6_300_000, 10, "green"),
          quarter(
            wahat,
            "2026-09-30",
            4_900_000,
            700_000,
            7_000_000,
            11,
            "green",
            "عقد مع موزع في ورقلة.",
          ),
          quarter(triko, "2025-06-30", 3_000_000, 150_000, 2_400_000, 14, "green"),
          quarter(
            triko,
            "2025-09-30",
            2_600_000,
            -200_000,
            1_500_000,
            14,
            "amber",
            "تأخر في تسليم طلبية الزي المهني.",
          ),
        ])
    ).error,
    "متابعات المحفظة",
  );
}

// -------------------------------------------------------- community and rooms

/**
 * A few posts (shown with a "demo account" label) and an open room where the
 * demo accountant and the demo company review the November G50.
 */
async function seedCommunity(ids: Record<DemoKey, string>) {
  const db = await admin();
  const { data: posts, error } = await db
    .from("community_posts")
    .insert([
      {
        author_id: ids.professor,
        kind: "opportunity",
        body: "أبحث عن مؤسسة في بسكرة تستقبل ثلاثة طلبة ماستر لتربص تطبيقي في المحاسبة خلال فيفري.",
      },
      {
        author_id: ids.startup,
        kind: "question",
        body: "فاتورة كهرباء ديسمبر تصلنا في جانفي. هل نسجلها في 2026 أو في 2027؟",
      },
      {
        author_id: ids.accountant,
        kind: "poll",
        body: "ما أكثر شيء يأخذ وقتك في نهاية الشهر؟",
        poll_options: ["جمع الفواتير", "تصريح G50", "كشوف الأجور", "متابعة الديون"],
      },
    ])
    .select("id,kind");
  check(error, "منشورات المجتمع");
  const post = (kind: string) => posts!.find((p) => p.kind === kind)!.id;
  check(
    (
      await db.from("community_replies").insert([
        {
          post_id: post("question"),
          author_id: ids.accountant,
          body: "في 2026، لأن المصروف يخص ديسمبر. سجّلوها ضمن الفواتير التي لم تصل (حساب 408).",
        },
        {
          post_id: post("opportunity"),
          author_id: ids.startup,
          body: "نستقبل طالبين. نفتح غرفة ونتفق على البرنامج.",
        },
      ])
    ).error,
    "ردود المجتمع",
  );
  check(
    (
      await db.from("community_votes").insert([
        { post_id: post("poll"), user_id: ids.startup, option_index: 0 },
        { post_id: post("poll"), user_id: ids.investor, option_index: 1 },
        { post_id: post("poll"), user_id: ids.professor, option_index: 1 },
      ])
    ).error,
    "استطلاع المجتمع",
  );

  const { data: room, error: roomErr } = await db.rpc("create_room", {
    p_room: {
      created_by: ids.accountant,
      title: "مراجعة G50 نوفمبر 2026",
      kind: "meeting",
      file_owner_id: ids.startup,
      period_year: 2026,
      period_month: 11,
    },
    p_invitees: [ids.startup],
  });
  check(roomErr, "غرفة العرض");
  check(
    (
      await db.from("room_messages").insert({
        room_id: room!,
        author_id: ids.accountant,
        body: "راجعت فواتير نوفمبر. هل بقيت فاتورة شراء لم تُدخل بعد؟",
      })
    ).error,
    "رسائل غرفة العرض",
  );
  check(
    (
      await db.from("room_decisions").insert({
        room_id: room!,
        body: "إيداع تصريح نوفمبر في قباضة الضرائب",
        assignee_id: ids.startup,
        created_by: ids.accountant,
      })
    ).error,
    "قرارات غرفة العرض",
  );
}
