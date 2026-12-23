import markUrl from "@/assets/auditnova-mark.webp";
import roundLogoUrl from "@/assets/auditnova-logo-round.webp";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

export function Logo({
  size = 36,
  withWordmark = true,
  variant = "inline",
  className,
  wordmarkClassName,
  imageClassName,
}: {
  size?: number;
  withWordmark?: boolean;
  variant?: "inline" | "stacked";
  className?: string;
  wordmarkClassName?: string;
  imageClassName?: string;
}) {
  const { t } = useTranslation();
  const stacked = variant === "stacked";
  return (
    <Link
      to="/"
      className={[
        stacked ? "flex flex-col items-center gap-3 group" : "flex items-center gap-2 group",
        className ?? "",
      ]
        .join(" ")
        .trim()}
    >
      {withWordmark && stacked && (
        <span
          className={[
            "font-display font-bold text-3xl tracking-tight text-current/95 drop-shadow-sm",
            "group-hover:text-primary-foreground transition-colors",
            wordmarkClassName ?? "",
          ]
            .join(" ")
            .trim()}
        >
          {t("brand.name")}
        </span>
      )}
      <img
        src={stacked ? roundLogoUrl : markUrl}
        alt={t("brand.name")}
        width={size}
        height={size}
        className={[
          stacked
            ? "rounded-full object-cover"
            : "object-contain dark:rounded-md dark:bg-white dark:p-0.5",
          imageClassName ?? "",
        ]
          .join(" ")
          .trim()}
        style={{ width: size, height: size }}
      />
      {withWordmark && !stacked && (
        <span
          className={[
            "font-display font-bold text-lg tracking-tight text-secondary dark:text-foreground group-hover:text-primary transition-colors",
            wordmarkClassName ?? "",
          ]
            .join(" ")
            .trim()}
        >
          {t("brand.name")}
        </span>
      )}
    </Link>
  );
}
