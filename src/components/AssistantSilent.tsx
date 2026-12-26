import { useTranslation } from "react-i18next";

/** The score was saved, but the assistant wrote nothing about it. */
export function assistantSilent(report: unknown) {
  return (
    (report as { assistantAnswered?: boolean } | null | undefined)?.assistantAnswered === false
  );
}

export function AssistantSilent() {
  const { t } = useTranslation();
  return (
    <p role="status" className="rounded-lg border border-warning/50 bg-warning/10 p-3">
      {t("startup.noAnswer")}
    </p>
  );
}
