import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DoorOpen, Flag, MessageCircle, MoreHorizontal, ThumbsUp, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  deletePost,
  deleteReply,
  likePost,
  replyToPost,
  reportPost,
  votePost,
  type listPosts,
  type PostKind,
} from "@/lib/community.functions";
import { ACCOUNT_TYPE_LABELS } from "@/lib/admin-labels";
import { joinFacts, timeAgo } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export type Post = Awaited<ReturnType<typeof listPosts>>["posts"][number];

export const KIND_LABELS: Record<PostKind, string> = {
  news: "خبر",
  question: "سؤال",
  opportunity: "فرصة",
  poll: "استطلاع",
};

function DemoLabel() {
  return (
    <Badge variant="outline" className="font-normal">
      {tr("حساب عرض")}
    </Badge>
  );
}

function Poll({ post, onVote, busy }: { post: Post; onVote: (i: number) => void; busy: boolean }) {
  const { options, votes, myVote } = post.poll!;
  const total = votes.reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-2">
      {options.map((o, i) => {
        const pct = total ? Math.round((100 * (votes[i] ?? 0)) / total) : 0;
        const on = myVote === i;
        return (
          <button
            key={i}
            type="button"
            aria-pressed={on}
            disabled={busy}
            onClick={() => onVote(i)}
            className={cn(
              "relative flex min-h-12 w-full items-center justify-between gap-3 overflow-hidden rounded-xl border px-4 py-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-primary" : "hover:border-primary/50",
            )}
          >
            <span
              aria-hidden="true"
              style={{ width: `${pct}%` }}
              className={cn(
                "absolute inset-y-0 start-0 transition-[width] duration-500",
                on ? "bg-primary/25" : "bg-muted",
              )}
            />
            <span className="relative min-w-0 break-words font-medium">
              <bdi>{o}</bdi>
            </span>
            <span className="relative font-bold tabular-nums">{pct}%</span>
          </button>
        );
      })}
      <p className="text-sm text-muted-foreground">
        {myVote === null
          ? tr("عدد الأصوات: {{v0}}. اختر إجابة لتصوّت.", { v0: total })
          : tr("عدد الأصوات: {{v0}}، وصوتك محسوب.", { v0: total })}
      </p>
    </div>
  );
}

export function PostCard({ post, isAdmin }: { post: Post; isAdmin: boolean }) {
  const qc = useQueryClient();
  const likeFn = useTypedServerFn(likePost);
  const voteFn = useTypedServerFn(votePost);
  const replyFn = useTypedServerFn(replyToPost);
  const reportFn = useTypedServerFn(reportPost);
  const deleteFn = useTypedServerFn(deletePost);
  const deleteReplyFn = useTypedServerFn(deleteReply);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["community-posts"] });
  const onError = (e: Error) => toast.error(tr(e.message));

  const like = useMutation({
    mutationFn: () => likeFn({ id: post.id, on: !post.liked }),
    onSuccess: refresh,
    onError,
  });
  const vote = useMutation({
    mutationFn: (option: number) => voteFn({ id: post.id, option }),
    onSuccess: refresh,
    onError,
  });
  const reply = useMutation({
    mutationFn: () => replyFn({ id: post.id, body: text }),
    onSuccess: () => {
      setText("");
      refresh();
    },
    onError,
  });
  const report = useMutation({
    mutationFn: () => reportFn({ id: post.id }),
    onSuccess: () => toast.success(tr("وصل بلاغك إلى إدارة المنصة")),
    onError,
  });
  const remove = useMutation({
    mutationFn: () => deleteFn({ id: post.id }),
    onSuccess: () => {
      toast.success(tr("حُذف المنشور"));
      refresh();
    },
    onError,
  });
  const removeReply = useMutation({
    mutationFn: (id: string) => deleteReplyFn({ id }),
    onSuccess: refresh,
    onError,
  });
  const topic = post.body.replace(/\s+/g, " ").slice(0, 80);

  return (
    <article className="space-y-4 rounded-2xl border bg-card p-4 md:p-5">
      <header className="flex items-start gap-3">
        <PersonAvatar name={post.author.name} accountType={post.author.accountType} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <strong className="break-words">{post.author.name}</strong>
            {post.author.demo && <DemoLabel />}
          </p>
          <p className="text-sm text-muted-foreground">
            {joinFacts([ACCOUNT_TYPE_LABELS[post.author.accountType], timeAgo(post.created_at)])}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-accent px-3 py-0.5 text-sm font-semibold text-accent-foreground">
          {tr(KIND_LABELS[post.kind])}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-me-2 h-8 w-8"
              aria-label={tr("خيارات المنشور")}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {(post.mine || isAdmin) && (
              <DropdownMenuItem onSelect={() => remove.mutate()}>
                <Trash2 className="me-2 h-4 w-4" /> {tr("احذف المنشور")}
              </DropdownMenuItem>
            )}
            {!post.mine && (
              <DropdownMenuItem onSelect={() => report.mutate()}>
                <Flag className="me-2 h-4 w-4" /> {tr("أبلغ الإدارة عنه")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <p dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
        {post.body}
      </p>
      {post.poll && <Poll post={post} busy={vote.isPending} onVote={(i) => vote.mutate(i)} />}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          aria-pressed={post.liked}
          disabled={like.isPending}
          onClick={() => like.mutate()}
          className={cn(post.liked && "border-primary bg-primary/10")}
        >
          <ThumbsUp className="me-1 h-4 w-4" /> {tr("مفيد ({{v0}})", { v0: post.likes })}
        </Button>
        <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
          <MessageCircle className="me-1 h-4 w-4" />{" "}
          {tr("الردود ({{v0}})", { v0: post.replies.length })}
        </Button>
        <Button asChild variant="outline">
          <Link
            to="/dashboard/rooms"
            search={{ topic, ...(post.mine ? {} : { with: post.author.id }) }}
          >
            <DoorOpen className="me-1 h-4 w-4" /> {tr("افتح غرفة حول هذا")}
          </Link>
        </Button>
      </div>

      {open && (
        <div className="space-y-4 rounded-xl bg-muted/50 p-4">
          {post.replies.map((r) => (
            <div key={r.id} className="flex items-start gap-3">
              <PersonAvatar
                name={r.author.name}
                accountType={r.author.accountType}
                className="h-8 w-8 text-sm"
              />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <strong>{r.author.name}</strong>
                  {r.author.demo && <DemoLabel />}
                  <span className="text-muted-foreground">{timeAgo(r.created_at)}</span>
                </p>
                <p dir="auto" className="whitespace-pre-wrap break-words">
                  {r.body}
                </p>
              </div>
              {(r.mine || isAdmin) && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={tr("احذف رد {{v0}}", { v0: r.author.name })}
                  onClick={() => removeReply.mutate(r.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) reply.mutate();
            }}
          >
            <Input
              value={text}
              maxLength={1000}
              onChange={(e) => setText(e.target.value)}
              aria-label={tr("اكتب رداً")}
              placeholder={tr("اكتب رداً")}
              className="bg-card"
            />
            <Button type="submit" disabled={!text.trim() || reply.isPending}>
              {tr("رد")}
            </Button>
          </form>
        </div>
      )}
    </article>
  );
}
