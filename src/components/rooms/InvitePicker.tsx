import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { roomContacts } from "@/lib/rooms.functions";
import { searchUsers } from "@/lib/messages.functions";
import { ACCOUNT_TYPE_LABELS } from "@/lib/admin-labels";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export type Pick = { id: string; name: string };

/** Choose people from my contacts, or search any member by name. */
export function InvitePicker({
  picked,
  onToggle,
  include,
  exclude = [],
}: {
  picked: Pick[];
  onToggle: (p: Pick) => void;
  include?: string;
  exclude?: string[];
}) {
  const [q, setQ] = useState("");
  const contactsFn = useTypedServerFn(roomContacts);
  const searchFn = useTypedServerFn(searchUsers);
  const { data } = useQuery({
    queryKey: ["room-contacts", include ?? ""],
    queryFn: () => contactsFn({ include }),
  });
  const searching = q.trim().length >= 2;
  const { data: found, isFetching } = useQuery({
    queryKey: ["room-people", q.trim()],
    queryFn: () => searchFn({ q: q.trim() }),
    enabled: searching,
  });
  const people = (
    searching
      ? (found ?? []).map((u) => ({
          id: u.id,
          name: `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || "—",
          accountType: undefined as string | undefined,
        }))
      : (data?.contacts ?? [])
  ).filter((p) => !exclude.includes(p.id));

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={tr("ابحث عن عضو بالاسم")}
          placeholder={tr("ابحث عن عضو بالاسم")}
          className="ps-9"
        />
      </div>
      <ul className="max-h-52 space-y-1.5 overflow-y-auto">
        {people.map((p) => {
          const on = picked.some((x) => x.id === p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle({ id: p.id, name: p.name })}
                className={cn(
                  "flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-1.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary/10" : "hover:bg-muted/50",
                )}
              >
                <PersonAvatar name={p.name} accountType={p.accountType} className="h-8 w-8" />
                <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                {p.accountType && (
                  <span className="text-xs text-muted-foreground">
                    {ACCOUNT_TYPE_LABELS[p.accountType]}
                  </span>
                )}
                <span className="text-sm font-semibold text-primary">
                  {on ? tr("مدعو") : tr("ادعُ")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {searching && !isFetching && people.length === 0 && (
        <p className="text-sm text-muted-foreground">{tr("لا يوجد عضو بهذا الاسم.")}</p>
      )}
      {!searching && data && people.length === 0 && (
        <p className="text-sm text-muted-foreground">{tr("اكتب اسم العضو للبحث عنه في المنصة.")}</p>
      )}
    </div>
  );
}
