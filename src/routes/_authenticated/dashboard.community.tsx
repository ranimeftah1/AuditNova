import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AnnouncementBand } from "@/components/community/AnnouncementBand";
import { AnnouncementComposer } from "@/components/community/AnnouncementComposer";
import { PostCard } from "@/components/community/PostCard";
import { PostComposer } from "@/components/community/PostComposer";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listPosts } from "@/lib/community.functions";
import { listRooms } from "@/lib/rooms.functions";
import type { AccountType } from "@/lib/account-types";
import { getAccount } from "@/lib/session";
import { fmtDateTime, joinFacts } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/community")({
  head: () => ({
    meta: [{ title: tr("مجتمع أوديتنوفا") }, { name: "robots", content: "noindex" }],
  }),
  component: CommunityPage,
});

const FILTERS: [AccountType | null, string][] = [
  [null, "الكل"],
  ["enterprise", "المؤسسات"],
  ["professional", "المحاسبون والمهنيون"],
  ["investor", "المستثمرون"],
  ["academic", "الجامعة"],
];

function CommunityPage() {
  const [audience, setAudience] = useState<AccountType | null>(null);
  const postsFn = useTypedServerFn(listPosts);
  const roomsFn = useTypedServerFn(listRooms);
  const { data: account } = useQuery({ queryKey: ["my-account"], queryFn: () => getAccount() });
  const isAdmin = Boolean(account?.isAdmin);
  const posts = useInfiniteQuery({
    queryKey: ["community-posts", audience],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => postsFn({ audience, before: pageParam }),
    getNextPageParam: (last) => last.next,
    refetchInterval: 60_000,
  });
  const { data: rooms } = useQuery({ queryKey: ["rooms"], queryFn: () => roomsFn() });
  const all = posts.data?.pages.flatMap((p) => p.posts) ?? [];
  const open = rooms?.open ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold md:text-3xl">
            <UsersRound className="h-7 w-7 text-primary" /> {tr("مجتمع أوديتنوفا")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("المكان الذي يجمع كل أعضاء المنصة: مؤسسات، محاسبون، مستثمرون وجامعة.")}
          </p>
        </div>
        {isAdmin && <AnnouncementComposer />}
      </header>

      <AnnouncementBand isAdmin={isAdmin} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label={tr("المنشورات")} className="min-w-0 space-y-4">
          <PostComposer />
          <div className="flex flex-wrap gap-2" role="group" aria-label={tr("من تريد أن تقرأ؟")}>
            {FILTERS.map(([key, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={audience === key}
                onClick={() => setAudience(key)}
                className={cn(
                  "min-h-10 rounded-full border px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  audience === key
                    ? "border-secondary bg-secondary text-secondary-foreground"
                    : "border-input bg-card hover:bg-muted/50",
                )}
              >
                {tr(label)}
              </button>
            ))}
          </div>
          {posts.isLoading && (
            <>
              <Skeleton className="h-44 w-full rounded-2xl" />
              <Skeleton className="h-44 w-full rounded-2xl" />
            </>
          )}
          {posts.error && (
            <p role="alert" className="text-sm text-destructive">
              {tr((posts.error as Error).message)}
            </p>
          )}
          {posts.data && all.length === 0 && (
            <div className="rounded-2xl border border-dashed p-8 text-center">
              <p className="font-semibold">
                {audience === null
                  ? tr("لا يوجد منشور بعد. كن أول من يكتب.")
                  : tr("لا يوجد منشور من هذه الفئة بعد.")}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {tr("اطرح سؤالاً محاسبياً، أو اعرض فرصة، أو ابحث عن شريك.")}
              </p>
            </div>
          )}
          {all.map((p) => (
            <PostCard key={p.id} post={p} isAdmin={isAdmin} />
          ))}
          {posts.hasNextPage && (
            <Button
              variant="outline"
              className="w-full"
              disabled={posts.isFetchingNextPage}
              onClick={() => posts.fetchNextPage()}
            >
              {tr("اعرض منشورات أقدم")}
            </Button>
          )}
        </section>

        <aside className="order-first self-start lg:order-none">
          <section className="space-y-3 rounded-2xl border bg-card p-4">
            <h2 className="text-lg font-bold">{tr("غرفك المفتوحة")}</h2>
            {open.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tr("افتح غرفة مع محاسبك أو شريكك حول تصريح أو موضوع، واخرجوا بمحضر ومهام.")}
              </p>
            ) : (
              <ul className="divide-y">
                {open.slice(0, 4).map((r) => {
                  const here = r.members.filter((m) => m.here).length;
                  return (
                    <li key={r.id}>
                      <Link
                        to="/dashboard/rooms/$roomId"
                        params={{ roomId: r.id }}
                        className="block rounded-lg py-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="block break-words font-semibold">
                          <bdi>{r.title}</bdi>
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {joinFacts([
                            r.myStatus === "invited" && tr("دعوة جديدة"),
                            here > 0
                              ? tr("داخلها الآن: {{v0}}", { v0: here })
                              : r.starts_at && new Date(r.starts_at) > new Date()
                                ? fmtDateTime(r.starts_at)
                                : tr("لا أحد داخلها الآن"),
                          ])}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <Button asChild className="w-full">
              <Link to="/dashboard/rooms">{tr("ادخل إلى الغرف")}</Link>
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
