import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Connection servers for a member who may talk in this room; the relay key stays here. */
export const voiceServers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ roomId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed, error } = await context.supabase.rpc("can_write_room", {
      _room: data.roomId,
    });
    if (error || !allowed) throw new Error("انتهت هذه الغرفة");
    const { iceServers } = await import("@/lib/voice.server");
    return { iceServers: await iceServers(context.userId) };
  });
