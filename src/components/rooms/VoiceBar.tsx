import { Ear, Loader2, Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MicProblem, RoomVoice } from "@/hooks/use-room-voice";
import { cn } from "@/lib/utils";
import { currentLang, tr } from "@/lib/tr";

const quiet =
  "border-white/30 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit focus-visible:ring-white";

function problemText(problem: MicProblem) {
  switch (problem) {
    case "refused":
      return tr(
        "المتصفح لا يسمح باستعمال الميكروفون. اضغط على رمز القفل بجانب عنوان الموقع، واسمح بالميكروفون، ثم حاول مرة أخرى.",
      );
    case "missing":
      return tr("لا يوجد ميكروفون موصول بهذا الجهاز. وصّل واحداً ثم حاول مرة أخرى.");
    case "busy":
      return tr("تطبيق آخر يستعمل الميكروفون. أغلقه ثم حاول مرة أخرى.");
    case "unsupported":
      return tr("هذا المتصفح لا يدعم الصوت. افتح الصفحة في Chrome أو Edge أو Safari أو Firefox.");
  }
}

/** Joining, muting and leaving the voice of a room. */
export function VoiceBar({ voice, names }: { voice: RoomVoice; names: string[] }) {
  const { view, joining, problem } = voice;

  if (view && !joining) {
    return (
      <section aria-label={tr("الصوت")} className="space-y-3 border-t border-white/15 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {view.hasMic ? (
            <Button
              aria-pressed={view.muted}
              variant="outline"
              className={cn(
                "min-w-40",
                view.muted
                  ? quiet
                  : "border-transparent bg-emerald-600 text-white hover:bg-emerald-700 hover:text-white focus-visible:ring-white",
              )}
              onClick={voice.toggleMute}
            >
              {view.muted ? <MicOff className="me-1 h-4 w-4" /> : <Mic className="me-1 h-4 w-4" />}
              {view.muted ? tr("شغّل الميكروفون") : tr("اكتم الميكروفون")}
            </Button>
          ) : (
            <span className="inline-flex items-center gap-2 text-sm">
              <Ear className="h-4 w-4" /> {tr("تسمع الغرفة بلا ميكروفون")}
            </span>
          )}
          <Button variant="outline" className={quiet} onClick={voice.leave}>
            <PhoneOff className="me-1 h-4 w-4" /> {tr("اخرج من الصوت")}
          </Button>
          {view.soundBlocked && (
            <Button variant="outline" className={quiet} onClick={voice.resumeSound}>
              <Volume2 className="me-1 h-4 w-4" /> {tr("اسمع الآخرين")}
            </Button>
          )}
        </div>
        <p className="text-sm opacity-80">
          {Object.values(view.members).some((m) => m.state === "unreachable")
            ? tr(
                "لم يصل الصوت بينك وبين أحد الأعضاء. شبكة أحدكما تمنع الاتصال المباشر: جرّب شبكة أخرى، والمحادثة المكتوبة تبقى متاحة.",
              )
            : tr("لا يُسجَّل الصوت، ويتوقف إذا غادرت هذه الصفحة.")}
        </p>
      </section>
    );
  }

  return (
    <section aria-label={tr("الصوت")} className="space-y-3 border-t border-white/15 pt-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          disabled={joining}
          className="bg-white text-slate-900 hover:bg-white/90 focus-visible:ring-white"
          onClick={() => void voice.join()}
        >
          {joining ? (
            <Loader2 className="me-1 h-4 w-4 animate-spin" />
          ) : (
            <Mic className="me-1 h-4 w-4" />
          )}
          {problem ? tr("حاول مرة أخرى") : tr("ادخل بالصوت")}
        </Button>
        {!joining && (
          <Button variant="outline" className={quiet} onClick={() => void voice.join(true)}>
            <Ear className="me-1 h-4 w-4" /> {tr("اسمع فقط")}
          </Button>
        )}
        {!problem && (
          <p className="text-sm opacity-80">
            {joining ? (
              tr("إذا سألك المتصفح عن الميكروفون فاضغط على السماح.")
            ) : names.length > 0 ? (
              <>
                {tr("على الصوت الآن:")}{" "}
                <bdi>{new Intl.ListFormat(currentLang()).format(names)}</bdi>
              </>
            ) : (
              tr("الحديث مباشر بين أعضاء الغرفة ولا يُسجَّل.")
            )}
          </p>
        )}
      </div>
      {problem && (
        <p role="alert" className="max-w-prose text-sm">
          {problemText(problem)}
        </p>
      )}
    </section>
  );
}
