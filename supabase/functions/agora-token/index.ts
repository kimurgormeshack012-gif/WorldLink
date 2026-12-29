import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { RtcTokenBuilder, RtcRole } from "npm:agora-token@2.0.5";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return Response.json({ error: "Authentication required" }, { status: 401, headers: corsHeaders });
    }

    const jwt = authorization.slice(7);
    const appId = Deno.env.get("AGORA_APP_ID");
    const certificate = Deno.env.get("AGORA_APP_CERTIFICATE");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!appId || !certificate || !supabaseUrl || !anonKey) {
      throw new Error("Secure call service configuration is incomplete.");
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser(jwt);
    if (authError || !authData?.user) {
      return Response.json({ error: "Your session is invalid. Sign in again." }, { status: 401, headers: corsHeaders });
    }

    const { conversationId, callId, callType } = await req.json();
    if (typeof conversationId !== "string" || !/^[0-9a-f-]{36}$/i.test(conversationId) ||
        typeof callId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(callId) ||
        !["audio", "video"].includes(callType)) {
      return Response.json({ error: "Invalid call details" }, { status: 400, headers: corsHeaders });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("conversation_participants")
      .select("user_id")
      .eq("conversation_id", conversationId)
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (membershipError || !membership) {
      return Response.json({ error: "You are not a participant in this conversation." }, { status: 403, headers: corsHeaders });
    }

    const channelName = `wl_${callId}`;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(authData.user.id));
    const uid = (new DataView(digest).getUint32(0) % 2147483646) + 1;
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const token = RtcTokenBuilder.buildTokenWithUid(
      appId, certificate, channelName, uid, RtcRole.PUBLISHER, expiresAt, expiresAt
    );

    return Response.json({ token, appId, channelName, uid, callType, expiresAt }, { headers: corsHeaders });
  } catch (error) {
    console.error("Agora token error:", error?.message || error);
    return Response.json({ error: error?.message || "Could not create call token" }, { status: 500, headers: corsHeaders });
  }
});