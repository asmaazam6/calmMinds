import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { conversationId } = await req.json();
    if (!conversationId) throw new Error("conversationId required");

    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY missing");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No auth header");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify the user owns this conversation
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error("Not authenticated");

    const { data: conv } = await supabase
      .from("conversations")
      .select("user_id")
      .eq("id", conversationId)
      .maybeSingle();
    if (!conv || conv.user_id !== user.id) throw new Error("Forbidden");

    // Check memory enabled
    const { data: profile } = await supabase
      .from("profiles")
      .select("memory_enabled")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profile?.memory_enabled === false) {
      return new Response(JSON.stringify({ skipped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: msgs } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (!msgs || msgs.length < 2) {
      return new Response(JSON.stringify({ skipped: true, reason: "too few messages" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const transcript = msgs.map((m: any) => `${m.role.toUpperCase()}: ${m.content}`).join("\n\n");

    // Get existing memories to avoid duplicates
    const { data: existing } = await supabase
      .from("user_memories")
      .select("content")
      .eq("user_id", user.id)
      .limit(50);
    const existingList = (existing || []).map((m: any) => `- ${m.content}`).join("\n") || "(none yet)";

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
            content: `You analyze a mental-health conversation and extract long-term memory facts about the USER (not the AI). Output via tool call.

CATEGORIES: family, relationships, work, school, health, hobbies, fears, goals, preferences, struggles, strengths, general

RULES:
- Extract only durable facts (not fleeting moods). E.g. "Has a sister named Mia", "Works in marketing", "Struggles with sleep on Sundays", "Finds journaling helpful".
- DO NOT extract one-off feelings ("felt sad today" — skip).
- DO extract recurring patterns ("often feels overwhelmed by work deadlines").
- Skip facts already known (a similar one in the existing list).
- Importance 1-10: how useful for future conversations. Family/health/recurring struggles = 8-10. Hobbies/preferences = 4-6.
- Also write a 1-3 sentence summary of the conversation and pick an emotional tone.
- Emotional tone: one word — calm, anxious, sad, hopeful, frustrated, grateful, overwhelmed, angry, scared, mixed.
- Key topics: 2-5 short tags (e.g. "work stress", "sleep").

Existing memories (don't duplicate these):
${existingList}`,
          },
          {
            role: "user",
            content: `Extract memories and summarize this conversation:\n\n${transcript}`,
          },
        ],
        tools: [{
          type: "function",
          function: {
            name: "save_memory_extraction",
            description: "Save extracted memories and conversation summary",
            parameters: {
              type: "object",
              properties: {
                memories: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      category: { type: "string", enum: ["family", "relationships", "work", "school", "health", "hobbies", "fears", "goals", "preferences", "struggles", "strengths", "general"] },
                      content: { type: "string" },
                      importance: { type: "integer", minimum: 1, maximum: 10 },
                    },
                    required: ["category", "content", "importance"],
                    additionalProperties: false,
                  },
                },
                summary: { type: "string" },
                key_topics: { type: "array", items: { type: "string" } },
                emotional_tone: { type: "string" },
              },
              required: ["memories", "summary", "key_topics", "emotional_tone"],
              additionalProperties: false,
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "save_memory_extraction" } },
      }),
    });

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI extract error:", aiResp.status, t);
      throw new Error("AI extraction failed");
    }

    const aiData = await aiResp.json();
    const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall) throw new Error("No tool call returned");
    const result = JSON.parse(toolCall.function.arguments);

    // Insert memories
    if (result.memories?.length) {
      const rows = result.memories.map((m: any) => ({
        user_id: user.id,
        category: m.category,
        content: m.content,
        importance: m.importance,
        source: "chat",
        conversation_id: conversationId,
      }));
      await supabase.from("user_memories").insert(rows);
    }

    // Insert summary
    await supabase.from("chat_summaries").insert({
      user_id: user.id,
      conversation_id: conversationId,
      summary: result.summary,
      key_topics: result.key_topics || [],
      emotional_tone: result.emotional_tone,
    });

    return new Response(JSON.stringify({
      success: true,
      memories_added: result.memories?.length || 0,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("extract-memories error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
