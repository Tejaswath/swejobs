// Returns founders (and open jobs) for one startup, reading its public YC company page at most once
// every 30 days. Signed-in users only. Never follows LinkedIn links; only reads what YC publishes.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

import { parseYcCompanyPage } from "../_shared/ycPage.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CACHE_DAYS = 30;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return jsonResponse({ error: "Function is not configured." }, 500);

  const authHeader = request.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return jsonResponse({ error: "Missing authorization header." }, 401);
  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await authClient.auth.getUser();
  if (authError || !userData.user) return jsonResponse({ error: "Unauthorized." }, 401);

  let startupId = "";
  try {
    startupId = String((await request.json())?.startup_id ?? "").trim();
  } catch {
    // handled below
  }
  if (!startupId) return jsonResponse({ error: "startup_id is required." }, 400);

  const db = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: startup, error } = await db
    .from("startups")
    .select("id, slug, founders, jobs, founders_fetched_at")
    .eq("id", startupId)
    .maybeSingle();
  if (error) return jsonResponse({ error: "Could not read the startup." }, 500);
  if (!startup) return jsonResponse({ error: "Unknown startup." }, 404);

  const fetchedAt = startup.founders_fetched_at ? new Date(startup.founders_fetched_at).getTime() : 0;
  if (startup.founders && Date.now() - fetchedAt < CACHE_DAYS * 86_400_000) {
    return jsonResponse({ founders: startup.founders, jobs: startup.jobs ?? [], cached: true });
  }

  const pageUrl = `https://www.ycombinator.com/companies/${encodeURIComponent(startup.slug)}`;
  let html = "";
  try {
    const response = await fetch(pageUrl, { headers: { "User-Agent": "swejobs/1.0 (+https://swejobs.vercel.app)" } });
    if (!response.ok) return jsonResponse({ error: `YC page returned ${response.status}.` }, 502);
    html = await response.text();
  } catch {
    return jsonResponse({ error: "Could not reach the YC page." }, 502);
  }

  const { founders, jobs } = parseYcCompanyPage(html);
  await db
    .from("startups")
    .update({ founders, jobs, founders_fetched_at: new Date().toISOString() })
    .eq("id", startup.id);
  return jsonResponse({ founders, jobs, cached: false });
});
