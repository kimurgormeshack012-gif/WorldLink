import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { RtcTokenBuilder, RtcRole } from "npm:agora-token@2.0.5";

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) {
      return Response.json({ error: "Authentication required" }, { status: 401 });
    }

    const appId = Deno.env.get("AGORA_APP_ID");
    const certificate = Deno.env.get("AGORA_APP_CERTIFICATE");

    if (!appId || !certificate) {
      throw new Error("Agora server configuration missing");
    }

    const { channelName, uid, callType } = await req.json();

    if (
      typeof channelName !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(channelName) ||
      !Number.isInteger(uid) ||
      uid < 1
    ) {
      return Response.json({ error: "Invalid call details" }, { status: 400 });
    }

    const expiry = 3600;
    const now = Math.floor(Date.now() / 1000);
    const token = RtcTokenBuilder.buildTokenWithUid(
      appId,
      certificate,
      channelName,
      uid,
      RtcRole.PUBLISHER,
      now + expiry,
      now + expiry
    );

    return Response.json({
      token,
      appId,
      channelName,
      uid,
      callType: callType === "video" ? "video" : "audio",
      expiresAt: now + expiry
    });
  } catch (error) {
    console.error("Agora token error:", error.message);
    return Response.json({ error: "Could not create call token" }, { status: 500 });
  }
});
