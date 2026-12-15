import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return reply(405, { success: false, error: "method_not_allowed" });

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return reply(401, { success: false, error: "authentication_required" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return reply(500, { success: false, error: "server_configuration_incomplete" });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  try {
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return reply(401, { success: false, error: "invalid_session" });

    const body = await request.json().catch(() => ({}));
    const studyId = typeof body.study_id === "string" ? body.study_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studyId)) {
      return reply(400, { success: false, error: "invalid_study_id" });
    }

    const { data: study, error: studyError } = await serviceClient
      .from("benchmark_studies")
      .select("id,owner_id,status,visibility,minimum_cohort_size")
      .eq("id", studyId)
      .maybeSingle();
    if (studyError) return reply(500, { success: false, error: "study_lookup_failed" });
    if (!study || study.owner_id !== authData.user.id) {
      return reply(404, { success: false, error: "study_not_found_or_access_denied" });
    }
    if (study.visibility !== "aggregated") {
      return reply(409, { success: false, error: "aggregation_opt_in_required" });
    }
    if (study.status === "published") {
      return reply(409, { success: false, error: "study_already_published" });
    }
    if (study.status !== "collecting" && study.status !== "analyzing") {
      return reply(409, { success: false, error: "study_not_ready_for_analysis" });
    }

    // Preflight while the study is still collecting. Do not close the collection
    // window until every publication prerequisite except the analysis-stage flag
    // has been satisfied.
    let { data: readiness, error: readinessError } = await userClient.rpc("benchmark_study_readiness", {
      p_study_id: studyId
    });
    if (readinessError) return reply(500, { success: false, error: "readiness_check_failed" });

    if (study.status === "collecting") {
      const preflightBlockers = Array.isArray(readiness?.blockers)
        ? readiness.blockers.filter((blocker: string) => blocker !== "study_not_in_analysis_stage")
        : ["readiness_result_invalid"];
      if (preflightBlockers.length > 0) {
        return reply(409, {
          success: false,
          error: "study_not_ready_for_analysis",
          blockers: preflightBlockers,
          readiness
        });
      }

      const { error: advanceError } = await userClient.rpc("benchmark_advance_study", {
        p_study_id: studyId,
        p_target_status: "analyzing"
      });
      if (advanceError) {
        return reply(409, { success: false, error: advanceError.message });
      }

      // Re-read readiness after the state transition to guard against changes
      // between preflight and analysis.
      const postAdvance = await userClient.rpc("benchmark_study_readiness", {
        p_study_id: studyId
      });
      readiness = postAdvance.data;
      readinessError = postAdvance.error;
      if (readinessError) return reply(500, { success: false, error: "readiness_check_failed" });
    }

    if (!readiness?.ready_for_publication || (Array.isArray(readiness?.blockers) && readiness.blockers.length > 0)) {
      return reply(409, {
        success: false,
        error: "study_not_ready_for_publication",
        blockers: readiness?.blockers ?? [],
        readiness
      });
    }

    const { data: scoring, error: scoringError } = await userClient.rpc("benchmark_score_study", {
      p_study_id: studyId
    });
    if (scoringError) return reply(500, { success: false, error: scoringError.message });

    const { data: aggregation, error: aggregationError } = await serviceClient.rpc("benchmark_calculate_study", {
      p_study_id: studyId,
      p_publish: true
    });
    if (aggregationError) return reply(500, { success: false, error: aggregationError.message });
    if (!aggregation || aggregation.slices_written < 1) {
      return reply(409, { success: false, error: "no_publishable_aggregate_slices", readiness, scoring, aggregation });
    }

    const { data: reportId, error: reportError } = await userClient.rpc("benchmark_generate_report", {
      p_study_id: studyId,
      p_title: null
    });
    if (reportError) return reply(500, { success: false, error: reportError.message });

    return reply(200, {
      success: true,
      study_id: studyId,
      readiness,
      scoring,
      aggregation,
      report_id: reportId
    });
  } catch (_error) {
    return reply(500, { success: false, error: "unexpected_engine_error" });
  }
});
