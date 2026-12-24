/** Where browsers learn their public address and, when needed, a relay. */

const STUN: RTCIceServer = { urls: "stun:stun.cloudflare.com:3478" };
/** Longer than a working session; the page asks again after half of it. */
export const RELAY_TTL_SECONDS = 4 * 3600;

/**
 * Without a relay key, voice still works on most home and office networks. Some
 * mobile operators and company firewalls block direct connections: there, only
 * the relay (Cloudflare TURN) lets people hear each other.
 */
export async function iceServers(member: string): Promise<RTCIceServer[]> {
  const id = process.env.TURN_KEY_ID?.trim();
  const token = process.env.TURN_KEY_API_TOKEN?.trim();
  if (!id || !token) return [STUN];
  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ ttl: RELAY_TTL_SECONDS, customIdentifier: member }),
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { iceServers?: RTCIceServer[] };
    if (!Array.isArray(body.iceServers) || body.iceServers.length === 0) {
      throw new Error("empty answer");
    }
    return body.iceServers;
  } catch (e) {
    // A wrong key must not take voice away from the networks that do not need it.
    console.error("[voice] relay unavailable:", e instanceof Error ? e.message : e);
    return [STUN];
  }
}
