import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY missing");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No auth header");

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error("Not authenticated");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString();
    const monthAgoDate = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

    const [moodsRes, journalsRes, summariesRes, quizzesRes] = await Promise.all([
      supabase.from("mood_entries").select("mood, note, logged_at")
        .eq("user_id", user.id).gte("logged_at", monthAgoDate).order("logged_at"),
      supabase.from("journal_entries").select("content, prompt, created_at")
        .eq("user_id", user.id).gte("created_at", monthAgo).order("created_at"),
      supabase.from("chat_summaries").select("summary, emotional_tone, key_topics, created_at")
        .eq("user_id", user.id).gte("created_at", monthAgo).order("created_at"),
      supabase.from("quiz_responses").select("quiz_type, score, created_at")
        .eq("user_id", user.id).gte("created_at", monthAgo).order("created_at"),
    ]);

    const moods = moodsRes.data || [];
    const journals = journalsRes.data || [];
    const summaries = summariesRes.data || [];
    const quizzes = quizzesRes.data || [];

    if (moods.length + journals.length + summaries.length < 3) {
      return new Response(JSON.stringify({
        insights: [],
        message: "Not enough data yet. Keep using CalmMinds for a few more days and patterns will appear here.",
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const dataBlob = `MOODS (last 30 days, ${moods.length} entries):
${moods.map((m: any) => `${m.logged_at} [${new Date(m.logged_at).toLocaleDateString("en-US",{weekday:"short"})}]: ${m.mood}/5${m.note ? ` — ${m.note}` : ""}`).join("\n") || "(none)"}

JOURNAL ENTRIES (${journals.length}):
${journals.map((j: any) => `${j.created_at.slice(0,10)}: ${j.content.slice(0, 200)}`).join("\n") || "(none)"}

CHAT SUMMARIES (${summaries.length}):
${summaries.map((s: any) => `${s.created_at.slice(0,10)} [${s.emotional_tone}] [${(s.key_topics||[]).join(", ")}]: ${s.summary}`).join("\n") || "(none)"}

QUIZ SCORES (${quizzes.length}):
${quizzes.map((q: any) => `${q.created_at.slice(0,10)} ${q.quiz_type}: ${q.score}`).join("\n") || "(none)"}`;

    const aiResp = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GEMINI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: `You analyze a person's mental health data over the past month and find meaningful, gentle patterns. Output via tool call.

LOOK FOR:
- Day-of-week patterns (e.g. moods drop on Sundays)
- Recurring themes (e.g. work stress mentioned multiple times)
- Trends (e.g. moods improving over the month, anxiety decreasing)
- Triggers (e.g. sleep issues + low mood next day)
- Strengths (e.g. journaling correlates with better moods)

RULES:
- Only report patterns supported by 2+ data points.
- Tone: warm, gentle, NEVER clinical or alarming.
- Each insight is short (title + 1-2 sentence description).
- 2-5 insights max. Quality over quantity.
- insight_type: one of "trend", "trigger", "strength", "recurring_theme", "day_pattern".
- If data is mostly positive, surface strengths too — not just struggles.`,
          },
          { role: "user", content: dataBlob },
        ],
        tools: [{
          type: "function",
          function: {
            name: "save_insights",
            description: "Save detected patterns",
            parameters: {
              type: "object",
              properties: {
                insights: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      insight_type: { type: "string", enum: ["trend", "trigger", "strength", "recurring_theme", "day_pattern"] },
                      title: { type: "string" },
                      description: { type: "string" },
                    },
                    required: ["insight_type", "title", "description"],
                    additionalProperties: false,
                  },
                },
              },
              required: ["insights"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "save_insights" } },
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI analyze error:", aiResp.status, t);
      throw new Error("AI analysis failed");
    }

    const aiData = await aiResp.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call");
    const result = JSON.parse(toolCall.function.arguments);

    // Clear old insights for this period and insert new
    const periodStart = monthAgoDate;
    const periodEnd = new Date().toISOString().slice(0, 10);

    await supabase.from("pattern_insights").delete().eq("user_id", user.id);

    if (result.insights?.length) {
      const rows = result.insights.map((i: any) => ({
        user_id: user.id,
        insight_type: i.insight_type,
        title: i.title,
        description: i.description,
        period_start: periodStart,
        period_end: periodEnd,
      }));
      await supabase.from("pattern_insights").insert(rows);
    }

    return new Response(JSON.stringify({
      success: true,
      insights: result.insights || [],
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("analyze-patterns error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
