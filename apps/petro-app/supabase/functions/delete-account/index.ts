import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// يحذف حساب المستخدم الحالي وبياناته (مطلوب من Apple 5.1.1.v). الهوية من الـ JWT فقط.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error } = await userClient.auth.getUser();
    if (error || !user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const id = user.id;
    // بيانات مرتبطة بـ device_id (= معرّف المستخدم)
    for (const t of ["football_registrations", "football_subscriptions", "football_arrivals", "push_subscriptions"]) {
      await admin.from(t).delete().eq("device_id", id);
    }
    await admin.from("football_calls").delete().eq("captain_device_id", id);
    const { error: delErr } = await admin.auth.admin.deleteUser(id); // profiles وuser_roles تُحذف بالتتالي
    if (delErr) throw delErr;
    return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "unknown" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
