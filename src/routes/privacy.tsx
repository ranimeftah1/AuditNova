import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/LegalPage";
import { PRIVACY } from "@/lib/legal-content";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — AuditNova" },
      {
        name: "description",
        content:
          "How AuditNova collects, uses and protects personal data under Algerian Law 18-07.",
      },
    ],
    links: [{ rel: "canonical", href: "/privacy" }],
  }),
  component: () => <LegalPage docs={PRIVACY} />,
});
