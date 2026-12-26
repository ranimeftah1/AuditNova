import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { currentLang, tr } from "@/lib/tr";

type Wilaya = { code: number; name_ar: string; name_fr: string; name_en: string };

/** The wilayas in the language of the page, and the name of one from its number. */
export function useWilayas() {
  const { data } = useQuery({
    queryKey: ["wilayas"],
    staleTime: Infinity,
    queryFn: async (): Promise<Wilaya[]> => {
      const { data, error } = await supabase
        .from("wilayas")
        .select("code,name_ar,name_fr,name_en")
        .order("code");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  const key = `name_${currentLang()}` as "name_ar" | "name_fr" | "name_en";
  const wilayas = (data ?? []).map((w) => ({ code: w.code, name: w[key] || w.name_fr }));
  return {
    wilayas,
    wilayaName: (code: number | null | undefined) =>
      code ? (wilayas.find((w) => w.code === code)?.name ?? String(code)) : "",
  };
}

export function WilayaSelect({
  id,
  value,
  onChange,
  className,
}: {
  id?: string;
  value: number | null | undefined;
  onChange: (code: number) => void;
  className?: string;
}) {
  const { wilayas } = useWilayas();
  return (
    // A list that loads after the value calls back with an empty text: ignored.
    <Select value={value ? String(value) : ""} onValueChange={(v) => v && onChange(Number(v))}>
      <SelectTrigger id={id} className={className}>
        <SelectValue placeholder={tr("اختر الولاية")} />
      </SelectTrigger>
      <SelectContent>
        {wilayas.map((w) => (
          <SelectItem key={w.code} value={String(w.code)}>
            {w.code}. {w.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
