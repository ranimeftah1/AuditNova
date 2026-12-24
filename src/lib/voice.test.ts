import { afterEach, describe, expect, it, vi } from "vitest";
import { iceServers } from "./voice.server";
import { shouldOffer, type VoicePeer } from "./voice-call";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const peer = (session: string): VoicePeer => ({
  user: session,
  session,
  muted: false,
  joined_at: "",
});

describe("shouldOffer", () => {
  const room = [peer("a"), peer("b"), peer("c")];
  it("lets exactly one of each pair offer: the later one", () => {
    for (const x of room) {
      for (const y of room) {
        if (x === y) continue;
        const both = [
          shouldOffer(room, x.session, y.session),
          shouldOffer(room, y.session, x.session),
        ];
        expect(both.filter(Boolean)).toHaveLength(1);
      }
    }
    expect(shouldOffer(room, "c", "a")).toBe(true);
  });
  it("never offers to or from someone who left", () => {
    expect(shouldOffer(room, "a", "gone")).toBe(false);
    expect(shouldOffer(room, "gone", "a")).toBe(false);
  });
});

describe("iceServers", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const withKey = () => {
    vi.stubEnv("TURN_KEY_ID", "key");
    vi.stubEnv("TURN_KEY_API_TOKEN", "secret");
  };

  it("works without a relay key, and does not call anyone", async () => {
    vi.stubEnv("TURN_KEY_ID", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await iceServers("m")).toEqual([{ urls: "stun:stun.cloudflare.com:3478" }]);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("returns the short-lived relay credentials, never the key", async () => {
    withKey();
    const given = [{ urls: ["turn:x"], username: "u", credential: "c" }];
    const fetch = vi.fn().mockResolvedValue(Response.json({ iceServers: given }, { status: 201 }));
    vi.stubGlobal("fetch", fetch);
    const servers = await iceServers("m");
    expect(servers).toEqual(given);
    expect(JSON.stringify(servers)).not.toContain("secret");
    expect(fetch.mock.calls[0][0]).toContain("/v1/turn/keys/key/credentials/");
  });
  it("falls back to a direct connection when the key is wrong or the service is down", async () => {
    withKey();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 401 })));
    expect(await iceServers("m")).toHaveLength(1);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(await iceServers("m")).toHaveLength(1);
  });
});
