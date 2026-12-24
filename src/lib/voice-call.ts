import { supabase } from "@/integrations/supabase/client";

/**
 * One voice call in a room. Every pair of members is connected directly (WebRTC,
 * encrypted between the two browsers); the database only passes the two short
 * messages (offer, answer) that open each connection. Nothing is recorded.
 *
 * The member who came later offers, so two browsers never offer at the same time.
 */

export type VoicePeer = { user: string; session: string; muted: boolean; joined_at: string };
type Signal = { type: "offer" | "answer"; sdp: string; call: string };
type SyncResult = {
  gone?: boolean;
  peers?: VoicePeer[];
  signals?: { from: string; payload: Signal }[];
};
type Link = {
  pc: RTCPeerConnection;
  call: string;
  audio: HTMLAudioElement;
  startedAt: number;
  /** Sound received so far, to tell how loud the last moment was. */
  energy: number;
  duration: number;
};

export type LinkState = "connecting" | "connected" | "unreachable";
export type VoiceMember = { muted: boolean; speaking: boolean; state: LinkState };
/** Why a call ended without the member asking for it. */
export type VoiceEnd = "elsewhere" | "not-allowed";
export type VoiceView = {
  muted: boolean;
  /** False when the member only listens (no microphone, or permission refused). */
  hasMic: boolean;
  /** The browser refused to play sound until the member presses something. */
  soundBlocked: boolean;
  members: Record<string, VoiceMember>;
};

const FAST_MS = 1_000;
const STEADY_MS = 3_000;
/** An offer without a connection after this long is tried again. */
const RETRY_MS = 15_000;
/** Enough for the relay to answer on a slow mobile network. */
const GATHER_MS = 3_000;
/** Speech stays clear, and eight people stay light on a mobile plan. */
const MAX_BITRATE = 32_000;
const METER_MS = 250;
const SPEAKING_LEVEL = 0.02;
const SPEAKING_HOLD_MS = 500;

/** The later of the two offers; the list comes in order of arrival. */
export function shouldOffer(peers: VoicePeer[], me: string, other: string) {
  const mine = peers.findIndex((p) => p.session === me);
  const theirs = peers.findIndex((p) => p.session === other);
  return mine >= 0 && theirs >= 0 && mine > theirs;
}

function gathered(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, GATHER_MS);
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    });
  });
}

export class VoiceCall {
  readonly session = crypto.randomUUID();
  private links = new Map<string, Link>();
  /** When we first tried to reach each session; cleared once connected. */
  private waiting = new Map<string, number>();
  private peers: VoicePeer[] = [];
  private heardAt = new Map<string, number>();
  private timer?: ReturnType<typeof setTimeout>;
  private meter?: ReturnType<typeof setInterval>;
  private meterContext?: AudioContext;
  private analyser?: AnalyserNode;
  private samples?: Float32Array<ArrayBuffer>;
  private muted: boolean;
  private soundBlocked = false;
  private stopped = false;
  private lastView = "";
  private token = "";

  constructor(
    private room: string,
    private me: string,
    private mic: MediaStream | null,
    private getIceServers: () => Promise<RTCIceServer[]>,
    private onView: (view: VoiceView) => void,
    private onEnd: (why: VoiceEnd) => void,
  ) {
    this.muted = !mic;
    if (mic) {
      this.meterContext = new AudioContext();
      void this.meterContext.resume();
      this.analyser = this.meterContext.createAnalyser();
      this.analyser.fftSize = 2048;
      this.samples = new Float32Array(this.analyser.fftSize);
      this.meterContext.createMediaStreamSource(mic).connect(this.analyser);
      // Unplugged microphone, or permission withdrawn: carry on listening.
      mic.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (this.stopped) return;
        this.mic = null;
        this.muted = true;
        this.emit();
      });
    }
    window.addEventListener("pagehide", this.leaveOnUnload);
  }

  /** Enter the call; throws when the room refuses, so the page can say why. */
  async start() {
    const { data: first, error } = await this.call(true);
    if (error) {
      this.stop();
      throw new Error(error.message);
    }
    if (this.stopped) return void this.leave();
    this.take(first as SyncResult);
    this.meter = setInterval(() => this.measure(), METER_MS);
    this.plan();
  }

  setMuted(muted: boolean) {
    if (!this.mic) return;
    this.muted = muted;
    // The track sends silence at once; the others learn it right after.
    this.mic.getAudioTracks().forEach((t) => (t.enabled = !muted));
    this.emit();
    void this.sync();
  }

  /** After a press by the member, browsers allow the sound they had blocked. */
  resumeSound() {
    this.soundBlocked = false;
    this.links.forEach((l) => this.play(l.audio));
    this.emit();
  }

  /** Leave for good: tells the room, closes every connection and the microphone. */
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    window.removeEventListener("pagehide", this.leaveOnUnload);
    clearTimeout(this.timer);
    clearInterval(this.meter);
    void this.meterContext?.close();
    [...this.links.keys()].forEach((s) => this.drop(s));
    this.mic?.getTracks().forEach((t) => t.stop());
    void this.leave();
  }

  private leave() {
    return supabase.rpc("voice_leave", { _session: this.session }).then(() => undefined);
  }

  /** A closing tab cannot wait for an answer: `keepalive` lets the request finish. */
  private leaveOnUnload = () => {
    void fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/voice_leave`, {
      method: "POST",
      keepalive: true,
      headers: {
        "content-type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
        authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ _session: this.session }),
    }).catch(() => undefined);
    this.stop();
  };

  private async call(join: boolean) {
    // Kept fresh for the tab-closing request, which cannot ask for it.
    const { data } = await supabase.auth.getSession();
    this.token = data.session?.access_token ?? "";
    return await supabase.rpc("voice_sync", {
      _room: this.room,
      _session: this.session,
      _muted: this.muted,
      _join: join,
    });
  }

  private plan() {
    clearTimeout(this.timer);
    if (this.stopped) return;
    const busy = this.others().some((p) => this.stateOf(p.session) === "connecting");
    this.timer = setTimeout(() => void this.sync(), busy ? FAST_MS : STEADY_MS);
  }

  private syncing = false;
  private async sync() {
    if (this.syncing || this.stopped) return;
    this.syncing = true;
    try {
      const { data, error } = await this.call(false);
      if (this.stopped) return;
      if (error) {
        // A network cut keeps the open connections; a refusal ends the call.
        if (error.message.includes("voice_not_allowed")) this.end("not-allowed");
        return;
      }
      const result = data as SyncResult;
      if (result.gone) return this.end("elsewhere");
      this.take(result);
    } catch {
      // Offline: try again at the next turn.
    } finally {
      this.syncing = false;
      this.plan();
    }
  }

  private end(why: VoiceEnd) {
    this.stop();
    this.onEnd(why);
  }

  private others() {
    return this.peers.filter((p) => p.session !== this.session);
  }

  private take({ peers = [], signals = [] }: SyncResult) {
    this.peers = peers;
    const present = new Set(peers.map((p) => p.session));
    [...this.links.keys()].filter((s) => !present.has(s)).forEach((s) => this.drop(s));
    [...this.waiting.keys()].filter((s) => !present.has(s)).forEach((s) => this.waiting.delete(s));

    for (const { from, payload } of signals) {
      if (!present.has(from) || from === this.session) continue;
      if (payload.type === "offer") void this.answer(from, payload);
      else void this.accept(from, payload);
    }
    const now = Date.now();
    for (const { session } of this.others()) {
      const link = this.links.get(session);
      const state = link?.pc.connectionState;
      if (state === "connected") continue;
      if (!this.waiting.has(session)) this.waiting.set(session, now);
      if (!shouldOffer(peers, this.session, session)) continue;
      const stale = link && (state === "failed" || state === "closed");
      const late = link && state !== "disconnected" && now - link.startedAt > RETRY_MS;
      if (!link || stale || late) void this.offer(session);
    }
    this.emit();
  }

  private open(session: string, call: string, iceServers: RTCIceServer[]): Link {
    this.drop(session);
    const pc = new RTCPeerConnection({ iceServers });
    const audio = new Audio();
    audio.autoplay = true;
    const link: Link = { pc, call, audio, startedAt: Date.now(), energy: 0, duration: 0 };
    this.links.set(session, link);
    if (!this.waiting.has(session)) this.waiting.set(session, link.startedAt);
    pc.addEventListener("track", (e) => {
      audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      this.play(audio);
    });
    pc.addEventListener("connectionstatechange", () => {
      if (this.links.get(session) !== link) return;
      if (pc.connectionState === "connected") {
        this.waiting.delete(session);
        this.limitBitrate(pc);
      }
      this.emit();
      // Something changed: look again now instead of at the next slow turn.
      if (pc.connectionState === "failed") void this.sync();
    });
    return link;
  }

  private addMic(pc: RTCPeerConnection) {
    const track = this.mic?.getAudioTracks()[0];
    const transceiver =
      pc.getTransceivers()[0] ?? pc.addTransceiver("audio", { direction: "recvonly" });
    if (track && this.mic) {
      transceiver.direction = "sendrecv";
      transceiver.sender.setStreams?.(this.mic);
      void transceiver.sender.replaceTrack(track);
    }
  }

  private limitBitrate(pc: RTCPeerConnection) {
    const sender = pc.getSenders()[0];
    const params = sender?.getParameters();
    if (!params?.encodings?.[0]) return;
    params.encodings[0].maxBitrate = MAX_BITRATE;
    sender.setParameters(params).catch(() => undefined);
  }

  private async offer(session: string) {
    // Reserve the place before waiting, so the next turn does not offer twice.
    const link = this.open(session, crypto.randomUUID(), []);
    try {
      link.pc.setConfiguration({ iceServers: await this.getIceServers() });
      this.addMic(link.pc);
      await link.pc.setLocalDescription();
      await gathered(link.pc);
      await this.send(session, link, "offer");
    } catch (e) {
      this.failed(session, link, e);
    }
  }

  private async answer(session: string, offer: Signal) {
    const link = this.open(session, offer.call, []);
    try {
      link.pc.setConfiguration({ iceServers: await this.getIceServers() });
      await link.pc.setRemoteDescription({ type: "offer", sdp: offer.sdp });
      this.addMic(link.pc);
      await link.pc.setLocalDescription();
      await gathered(link.pc);
      await this.send(session, link, "answer");
    } catch (e) {
      this.failed(session, link, e);
    }
  }

  private async accept(session: string, answer: Signal) {
    const link = this.links.get(session);
    // The answer to an attempt we already gave up on.
    if (!link || link.call !== answer.call || link.pc.signalingState !== "have-local-offer") return;
    try {
      await link.pc.setRemoteDescription({ type: "answer", sdp: answer.sdp });
    } catch (e) {
      this.failed(session, link, e);
    }
  }

  private async send(session: string, link: Link, type: Signal["type"]) {
    if (this.stopped || this.links.get(session) !== link) return;
    const { error } = await supabase.rpc("voice_send", {
      _room: this.room,
      _session: this.session,
      _to: session,
      _payload: { type, call: link.call, sdp: link.pc.localDescription?.sdp ?? "" },
    });
    if (error) throw new Error(error.message);
  }

  /** The place stays free: the member who offers tries again at a next turn. */
  private failed(session: string, link: Link, error: unknown) {
    if (this.stopped || this.links.get(session) !== link) return;
    console.warn("[voice] connection attempt failed", error);
    this.drop(session);
    this.emit();
  }

  private drop(session: string) {
    const link = this.links.get(session);
    if (!link) return;
    this.links.delete(session);
    link.audio.srcObject = null;
    link.pc.close();
  }

  private play(audio: HTMLAudioElement) {
    if (!audio.srcObject) return;
    audio.play().catch((e: unknown) => {
      if (!(e instanceof DOMException) || e.name !== "NotAllowedError") return;
      this.soundBlocked = true;
      this.emit();
    });
  }

  private stateOf(session: string): LinkState {
    if (this.links.get(session)?.pc.connectionState === "connected") return "connected";
    const since = this.waiting.get(session);
    return since && Date.now() - since > 2 * RETRY_MS ? "unreachable" : "connecting";
  }

  /** Who is heard right now, four times a second. */
  private measure() {
    const now = Date.now();
    if (this.analyser && this.samples && !this.muted) {
      this.analyser.getFloatTimeDomainData(this.samples);
      const power = this.samples.reduce((sum, x) => sum + x * x, 0) / this.samples.length;
      if (Math.sqrt(power) > SPEAKING_LEVEL) this.heardAt.set(this.session, now);
    }
    this.links.forEach((link, session) => {
      if (link.pc.connectionState === "connected") void this.listenTo(session, link);
    });
    this.emit();
  }

  private async listenTo(session: string, link: Link) {
    const stats = await link.pc
      .getReceivers()[0]
      ?.getStats()
      .catch(() => null);
    stats?.forEach((x: RTCInboundRtpStreamStats) => {
      if (x.type !== "inbound-rtp") return;
      const energy = x.totalAudioEnergy ?? 0;
      const duration = x.totalSamplesDuration ?? 0;
      const heard = duration - link.duration;
      if (heard > 0 && Math.sqrt((energy - link.energy) / heard) > SPEAKING_LEVEL) {
        this.heardAt.set(session, Date.now());
      }
      link.energy = energy;
      link.duration = duration;
    });
  }

  private emit() {
    if (this.stopped) return;
    const now = Date.now();
    const members: Record<string, VoiceMember> = {};
    for (const p of this.peers) {
      const mine = p.session === this.session;
      const muted = mine ? this.muted : p.muted;
      members[p.user] = {
        muted,
        speaking: !muted && now - (this.heardAt.get(p.session) ?? 0) < SPEAKING_HOLD_MS,
        state: mine ? "connected" : this.stateOf(p.session),
      };
    }
    members[this.me] ??= { muted: this.muted, speaking: false, state: "connected" };
    const view: VoiceView = {
      muted: this.muted,
      hasMic: Boolean(this.mic),
      soundBlocked: this.soundBlocked,
      members,
    };
    const key = JSON.stringify(view);
    if (key === this.lastView) return;
    this.lastView = key;
    this.onView(view);
  }
}
