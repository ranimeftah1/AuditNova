import { useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { SUPPORTED_LOCALES, setLanguage } from "@/lib/i18n";
import { toast } from "sonner";

const LABELS: Record<string, string> = { ar: "العربية", fr: "Français", en: "English" };

/** Shown when the texts of a language could not be downloaded, in that language. */
const LOAD_ERROR: Record<string, string> = {
  ar: "تعذّر تغيير اللغة. تحقق من الاتصال وأعد المحاولة.",
  fr: "Impossible de changer la langue. Vérifiez la connexion et réessayez.",
  en: "Could not change the language. Check your connection and try again.",
};

export function LanguageSwitcher() {
  const { i18n } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Languages className="h-4 w-4" />
          <span className="hidden sm:inline">{LABELS[i18n.resolvedLanguage ?? "ar"]}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {SUPPORTED_LOCALES.map((l) => (
          <DropdownMenuItem
            key={l}
            onClick={() => setLanguage(l).catch(() => toast.error(LOAD_ERROR[l]))}
          >
            {LABELS[l]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
