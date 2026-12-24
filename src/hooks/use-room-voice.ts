import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { VoiceCall, type VoiceView } from "@/lib/voice-call";
import { voiceServers } from "@/lib/voice.functions";
import { tr } from "@/lib/tr";

export type MicProblem = "refused" | "missing" | "busy" | "unsupported";

const SERVERS_FRESH_MS = 2 * 3600_000;

function micProblem(e: unknown): MicProblem {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "refused";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unsupported";
}

/** Voice of one room: join, mute, leave, and who is heard. Ends with the page. */
export function useRoomVoice(roomId: string, me: string | undefined, allowed: boolean) {
  const serversFn = useTypedServerFn(voiceServers);
  const [view, setView] = useState<VoiceView | null>(null);
  const [joining, setJoining] = useState(false);
  const [problem, setProblem] = useState<MicProblem | null>(null);
  const call = useRef<VoiceCall | null>(null);
  /** Raised on leaving, so a join still waiting for the microphone gives up. */
  const attempt = useRef(0);

  const leave = useCallback(() => {
    attempt.current += 1;
    call.current?.stop();
    call.current = null;
    setView(null);
    setJoining(false);
    setProblem(null);
  }, []);

  // Room closed, access withdrawn, another room, or the page left.
  useEffect(() => {
    if (!allowed) leave();
  }, [allowed, leave]);
  useEffect(() => leave, [roomId, leave]);

  const join = async (listenOnly = false) => {
    if (!me || call.current || joining) return;
    const mine = ++attempt.current;
    const abandoned = () => mine !== attempt.current;
    setJoining(true);
    setProblem(null);
    let mic: MediaStream | null = null;
    if (!listenOnly) {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no microphone API");
        mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch (e) {
        if (abandoned()) return;
        setProblem(micProblem(e));
        setJoining(false);
        return;
      }
    }
    if (abandoned()) {
      mic?.getTracks().forEach((t) => t.stop());
      return;
    }

    let servers: { at: number; list: Promise<RTCIceServer[]> } | null = null;
    const getServers = () => {
      if (!servers || Date.now() - servers.at > SERVERS_FRESH_MS) {
        const list = serversFn({ roomId }).then((r) => r.iceServers);
        servers = { at: Date.now(), list };
        // A failed request is asked again by the next connection.
        list.catch(() => (servers = null));
      }
      return servers.list;
    };
    const next = new VoiceCall(roomId, me, mic, getServers, setView, (why) => {
      if (call.current !== next) return;
      leave();
      toast.info(
        why === "elsewhere"
          ? tr("انتقل صوتك إلى نافذة أخرى مفتوحة على الغرفة")
          : tr("انتهى الصوت في هذه الغرفة"),
      );
    });
    call.current = next;
    try {
      await next.start();
    } catch {
      if (call.current !== next) return;
      leave();
      toast.error(tr("تعذّر الدخول بالصوت. تأكد من الاتصال ثم حاول مرة أخرى."));
      return;
    }
    if (call.current === next) setJoining(false);
  };

  const active = view !== null;
  // Before joining: who is already on voice.
  const { data: present } = useQuery({
    queryKey: ["room-voice", roomId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("voice_present", { _room: roomId });
      if (error) throw new Error(error.message);
      return data as string[];
    },
    enabled: allowed && !active,
    refetchInterval: 5_000,
    retry: false,
  });

  return {
    view,
    joining,
    problem,
    present: allowed && !active ? (present ?? []) : [],
    join,
    leave,
    toggleMute: () => view && call.current?.setMuted(!view.muted),
    resumeSound: () => call.current?.resumeSound(),
  };
}

export type RoomVoice = ReturnType<typeof useRoomVoice>;
