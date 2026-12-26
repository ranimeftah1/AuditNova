import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Bot,
  Bell,
  MessageSquare,
  FileText,
  Building2,
  Gauge,
  ShieldAlert,
  TrendingUp,
  Briefcase,
  Users,
  BookOpen,
  Award,
  GraduationCap,
  Search,
  Scale,
  FolderKanban,
  LogOut,
  Rocket,
  Calculator,
  Receipt,
  Wallet,
  BookMarked,
  UserCheck,
  PenLine,
  Sparkles,
  ShieldCheck,
  Database,
  LockKeyhole,
  ClipboardCheck,
  UsersRound,
  DoorOpen,
  Milestone,
  Target,
  Store,
  MessageSquareText,
  CreditCard,
  CalendarClock,
} from "lucide-react";
import { Logo } from "./Logo";
import type { LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isProfessor } from "@/lib/academic-access";
import { isStartup, isMicroEnterprise, isSme } from "@/lib/enterprise-access";
import { tr, trDeep } from "@/lib/tr";
import { setActingClient } from "@/lib/acting-client";

type AccountType = "enterprise" | "professional" | "academic" | "investor";

type Item = {
  titleKey: string;
  url: string;
  icon: LucideIcon;
  /** Another page reached from the same item. */
  also?: string;
};

const SHARED: Item[] = [
  { titleKey: "sidebar.home", url: "/dashboard", icon: LayoutDashboard },
  { titleKey: "sidebar.community", url: "/dashboard/community", icon: UsersRound },
  { titleKey: "sidebar.rooms", url: "/dashboard/rooms", icon: DoorOpen },
  { titleKey: "dashboard.aiChat", url: "/dashboard/ai-chat", icon: Bot },
  { titleKey: "dashboard.notifications", url: "/dashboard/notifications", icon: Bell },
  { titleKey: "dashboard.messages", url: "/dashboard/messages", icon: MessageSquare },
  { titleKey: "dashboard.documents", url: "/dashboard/documents", icon: FileText },
];

const BY_TYPE: Record<Exclude<AccountType, "academic">, Item[]> = {
  enterprise: [
    { titleKey: "sidebar.company", url: "/dashboard/company", icon: Building2 },
    { titleKey: "sidebar.myListings", url: "/dashboard/my-listings", icon: FolderKanban },
    { titleKey: "sidebar.audit", url: "/dashboard/audit", icon: ClipboardCheck },
    { titleKey: "sidebar.health", url: "/dashboard/health", icon: Gauge },
    { titleKey: "sidebar.investment", url: "/dashboard/investment", icon: TrendingUp },
    { titleKey: "sidebar.kpi", url: "/dashboard/kpi", icon: Gauge },
    { titleKey: "sidebar.risk", url: "/dashboard/risk", icon: ShieldAlert },
    { titleKey: "sidebar.reports", url: "/dashboard/reports", icon: FileText },
  ],
  professional: [
    { titleKey: "sidebar.clients", url: "/dashboard/clients", icon: Users },
    { titleKey: "sidebar.workspace", url: "/dashboard/workspace", icon: Briefcase },
    { titleKey: "sidebar.analysis", url: "/dashboard/analysis", icon: TrendingUp },
    { titleKey: "sidebar.risk", url: "/dashboard/risk", icon: ShieldAlert },
    { titleKey: "sidebar.compliance", url: "/dashboard/compliance", icon: Scale },
    { titleKey: "sidebar.reports", url: "/dashboard/reports", icon: FileText },
    { titleKey: "sidebar.appointments", url: "/dashboard/appointments", icon: Bell },
  ],
  investor: [
    { titleKey: "sidebar.discovery", url: "/dashboard/discovery", icon: Search },
    { titleKey: "sidebar.evaluation", url: "/dashboard/evaluation", icon: Gauge },
    { titleKey: "sidebar.comparison", url: "/dashboard/comparison", icon: TrendingUp },
    { titleKey: "sidebar.diligence", url: "/dashboard/diligence", icon: Scale },
    { titleKey: "sidebar.portfolio", url: "/dashboard/portfolio", icon: FolderKanban },
  ],
};

const TAX: Item[] = [
  { titleKey: "sidebar.g50", url: "/dashboard/g50", icon: Calculator },
  { titleKey: "sidebar.payroll", url: "/dashboard/payroll", icon: Wallet },
  { titleKey: "sidebar.invoices", url: "/dashboard/invoices", icon: Receipt },
  { titleKey: "sidebar.scf", url: "/dashboard/scf", icon: BookOpen },
  {
    titleKey: "sidebar.annualTax",
    url: "/dashboard/annual-tax",
    icon: Scale,
    also: "/dashboard/ifu",
  },
  { titleKey: "sidebar.legalLibrary", url: "/dashboard/legal-library", icon: BookMarked },
];

/** What is due and when: a company's own dates, or those of every client. */
const DEADLINES: Item = {
  titleKey: "sidebar.deadlines",
  url: "/dashboard/deadlines",
  icon: CalendarClock,
};

/** Companies choose and follow the accountant who works on their file. */
const MY_ACCOUNTANT: Item = {
  titleKey: "sidebar.myAccountant",
  url: "/dashboard/accountant",
  icon: UserCheck,
};

/** Reading and commenting on the memos of students who invited you. */
const SUPERVISION: Item = {
  titleKey: "sidebar.supervision",
  url: "/dashboard/supervision",
  icon: MessageSquareText,
};

const STUDENT_PATH: Item[] = [
  { titleKey: "sidebar.graduation", url: "/dashboard/graduation", icon: Milestone },
  { titleKey: "sidebar.practice", url: "/dashboard/practice", icon: Target },
  { titleKey: "sidebar.training", url: "/dashboard/training", icon: Store },
];

const ACADEMIC_STUDENT: Item[] = [
  { titleKey: "sidebar.catalogue", url: "/dashboard/learning", icon: BookOpen },
  { titleKey: "sidebar.courses", url: "/dashboard/courses", icon: GraduationCap },
  { titleKey: "sidebar.quizzes", url: "/dashboard/quizzes", icon: Sparkles },
  { titleKey: "sidebar.certificates", url: "/dashboard/certificates", icon: Award },
  { titleKey: "sidebar.progress", url: "/dashboard/progress", icon: TrendingUp },
];

const ACADEMIC_PROFESSOR: Item[] = [
  SUPERVISION,
  { titleKey: "sidebar.teaching", url: "/dashboard/teaching", icon: PenLine },
  { titleKey: "sidebar.enrollments", url: "/dashboard/enrollments", icon: UserCheck },
  { titleKey: "sidebar.learning", url: "/dashboard/learning", icon: BookOpen },
];

const CDE_HUB: Item = {
  titleKey: "sidebar.cdeHub",
  url: "/dashboard/cde",
  icon: BookMarked,
};

const STARTUP_HUB: Item = {
  titleKey: "sidebar.startupHub",
  url: "/dashboard/startup",
  icon: Rocket,
};

const SME_HUB: Item = {
  titleKey: "sidebar.smeHub",
  url: "/dashboard/sme",
  icon: Briefcase,
};

const SME_ENTERPRISE: Item[] = [
  { titleKey: "sidebar.company", url: "/dashboard/company", icon: Building2 },
  { titleKey: "sidebar.reports", url: "/dashboard/reports", icon: FileText },
];

function enterpriseItems(subtype: string | null | undefined): Item[] {
  if (isStartup(subtype)) return [STARTUP_HUB, ...BY_TYPE.enterprise];
  if (isMicroEnterprise(subtype)) return [CDE_HUB, ...BY_TYPE.enterprise];
  if (isSme(subtype)) return [SME_HUB, ...SME_ENTERPRISE];
  return BY_TYPE.enterprise;
}

type Group = { titleKey: string; items: Item[] };

/** What each account has under the shared pages, in order. */
function groupsOf(type: AccountType, subtype: string | null | undefined): Group[] {
  const own = (items: Item[]): Group => ({ titleKey: `accounts.${type}.title`, items });
  if (type === "academic") {
    if (isProfessor(subtype)) return [own(ACADEMIC_PROFESSOR)];
    return [
      { titleKey: "sidebar.myStudies", items: STUDENT_PATH },
      // The same tools as a company, on the records of the training company.
      { titleKey: "sidebar.trainingTools", items: TAX },
      { titleKey: "sidebar.learning", items: ACADEMIC_STUDENT },
    ];
  }
  if (type === "enterprise") {
    return [
      { titleKey: "sidebar.taxModule", items: [DEADLINES, ...TAX, MY_ACCOUNTANT] },
      own(enterpriseItems(subtype)),
    ];
  }
  if (type === "professional") {
    return [
      { titleKey: "sidebar.taxModule", items: [DEADLINES, ...TAX] },
      own([...BY_TYPE.professional, ...(subtype === "Business Mentor" ? [SUPERVISION] : [])]),
    ];
  }
  return [own(BY_TYPE[type])];
}

const ADMIN_ITEMS: { label: string; url: string; icon: LucideIcon }[] = trDeep([
  { label: "لوحة الأدمين", url: "/dashboard/admin", icon: ShieldCheck },
  { label: "مخطط قاعدة البيانات", url: "/dashboard/schema", icon: Database },
]);

export function AppSidebar({
  accountType,
  accountSubtype,
  isAdmin = false,
}: {
  accountType: AccountType;
  accountSubtype?: string | null;
  isAdmin?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const path = useRouterState({ select: (s) => s.location.pathname });
  // The sidebar must sit on the side where the page starts: right in Arabic, left in French/English.
  // Otherwise its fixed panel covers the start of every page. Set after mount, as the server renders Arabic.
  const [side, setSide] = useState<"left" | "right">("right");
  useEffect(() => {
    setSide(i18n.language?.startsWith("ar") ? "right" : "left");
  }, [i18n.language]);
  return (
    <Sidebar collapsible="icon" side={side}>
      <SidebarHeader>
        <div className="px-2 py-2">
          <Logo size={28} />
        </div>
      </SidebarHeader>
      <SidebarContent>
        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>{tr("الإدارة")}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {ADMIN_ITEMS.map((i) => (
                  <SidebarMenuItem key={i.url}>
                    <SidebarMenuButton asChild isActive={path.startsWith(i.url)}>
                      <Link to={i.url}>
                        <i.icon className="h-4 w-4" />
                        <span>{i.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup>
          <SidebarGroupLabel>{t("sidebar.overview")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {SHARED.map((i) => (
                <SidebarMenuItem key={i.url}>
                  <SidebarMenuButton
                    asChild
                    isActive={
                      path === i.url || (i.url !== "/dashboard" && path.startsWith(`${i.url}/`))
                    }
                  >
                    <Link to={i.url}>
                      <i.icon className="h-4 w-4" />
                      <span>{t(i.titleKey)}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {groupsOf(accountType, accountSubtype).map((g) => (
          <SidebarGroup key={g.titleKey}>
            <SidebarGroupLabel>{t(g.titleKey)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((i) => (
                  <SidebarMenuItem key={i.url}>
                    <SidebarMenuButton
                      asChild
                      isActive={path === i.url || path === i.also || path.startsWith(`${i.url}/`)}
                    >
                      <Link to={i.url}>
                        <i.icon className="h-4 w-4" />
                        <span>{t(i.titleKey)}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={path === "/dashboard/subscription"}>
              <Link to="/dashboard/subscription">
                <CreditCard className="h-4 w-4" />
                <span>{tr("اشتراكي")}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={path === "/dashboard/privacy"}>
              <Link to="/dashboard/privacy">
                <LockKeyhole className="h-4 w-4" />
                <span>{tr("بياناتي وخصوصيتي")}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={async () => {
                setActingClient(null);
                await supabase.auth.signOut();
                window.location.href = "/";
              }}
            >
              <LogOut className="h-4 w-4" />
              <span>{t("nav.signout")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
