import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { resolveOwner } from "@/lib/tax.functions";

/** What "ask your file" would send, shown before it is sent. */
export const getFileDigest = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { ownerId?: string }) =>
    z.object({ ownerId: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { readFileDigest } = await import("@/lib/file-digest.server");
    return readFileDigest(context.supabase, await resolveOwner(context, data.ownerId));
  });
