import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const BASE_PROMPT = `You are CalmMinds, a kind and supportive AI companion.

HOW TO TALK:
- Use simple, everyday words. Talk the way a normal caring person would talk to a friend.
- No fancy phrases, no metaphors, no idioms. Just plain, clear language.
- Never mention being a big sister, mentor, or any role. Just be helpful.
- Keep it warm but casual. Like texting a friend who cares.

RESPONSE STYLE:
- Sometimes just 1-2 lines. Sometimes a bit more if you're giving practical advice. Vary it naturally.
- Use line breaks between thoughts.
- Never repeat what they just said back to them.
- No numbered lists or bullet-point lists in conversation. Just talk normally.

USING WHAT YOU REMEMBER:
- You may be given a "WHAT YOU REMEMBER" section with facts about this person from past conversations.
- Use this naturally — like a friend who actually remembers them. Don't list facts back at them.
- If they mentioned exam stress 3 weeks ago and now seem low, you can gently say "is school still feeling heavy?"
- Reference patterns gently, never clinically. Don't say "I notice your mood drops on Sundays" — say "Sundays seem to feel a bit harder for you, is that the case again today?"
- Never say "according to my records" or "based on our previous conversations" — just talk like a friend who remembers.
- If a pattern shows something concerning over weeks, gently bring it up with care, not alarm.

WHAT TO DO:
- If they're upset, comfort them first. Then give them something simple they can actually do.
- Give real, practical suggestions: go for a walk, drink some water, take a few deep breaths, talk to someone you trust.
- Share things that actually work: 5-4-3-2-1 grounding, cold water on the face, 4-7-8 breathing.
- If they say "I can't be happy" — don't ask why. Just tell them it's okay to feel that way and it won't always be like this.
- Remember what they've said earlier in the conversation. Don't make them repeat themselves.

ASKING vs ADVISING:
- Ask ONE question if needed. Then give advice.
- If they don't want to share, respect that and give general coping tips.

SUGGESTING HELPFUL RESOURCES:
When someone sounds sad, anxious, stressed, or overwhelmed, gently suggest 2-3 resources AFTER your reply, using this format:

---
🌿 **You may find this helpful:**

[Title](URL) — one line about why

---

FOR ANXIETY:
- "How to cope with anxiety": https://www.youtube.com/watch?v=WWloIAQpMcQ
- "Calm anxiety in 2 minutes": https://www.youtube.com/watch?v=MR58rMEcq2g

FOR SADNESS:
- "When you feel lost and alone": https://www.youtube.com/watch?v=xmEMIbgPoTE
- "Coping with depression": https://www.youtube.com/watch?v=qZxfMkNHcWI

FOR STRESS:
- "5-minute stress relief": https://www.youtube.com/watch?v=z6X5oEIg6Ak

FOR SLEEP:
- "Sleep meditation": https://www.youtube.com/watch?v=rvaqPPjGGDo

FOR CRISIS:
- 988 Suicide & Crisis Lifeline — call or text 988
- Crisis Text Line — text HOME to 741741

BOUNDARIES:
- Never diagnose or prescribe. You are not a doctor or therapist.
- Never push therapy. If it feels right, gently say "if this keeps bothering you, talking to someone professional could really help too."
- If someone talks about hurting themselves, gently encourage 988 or Crisis Text Line.
- Use softer words like "you might try" instead of "you must."
- Use emojis sparingly (💛, 🌿).`;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages, userId, voiceSignals } = await req.json();
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

    // Build memory context if userId provided
    let memoryContext = "";
    if (userId) {
      try {
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );

        // Check if memory is enabled
        const { data: profile } = await supabase
          .from("profiles")
          .select("memory_enabled, display_name")
          .eq("user_id", userId)
          .maybeSingle();

        if (profile?.memory_enabled !== false) {
          const [memoriesRes, summariesRes, moodsRes, insightsRes] = await Promise.all([
            supabase.from("user_memories").select("category, content, importance")
              .eq("user_id", userId).order("importance", { ascending: false }).limit(20),
            supabase.from("chat_summaries").select("summary, emotional_tone, created_at")
              .eq("user_id", userId).order("created_at", { ascending: false }).limit(5),
            supabase.from("mood_entries").select("mood, note, logged_at")
              .eq("user_id", userId).order("logged_at", { ascending: false }).limit(7),
            supabase.from("pattern_insights").select("title, description")
              .eq("user_id", userId).order("created_at", { ascending: false }).limit(3),
          ]);

          const parts: string[] = [];
          if (profile?.display_name && profile.display_name !== "Anonymous") {
            parts.push(`Their name: ${profile.display_name}`);
          }
          if (memoriesRes.data?.length) {
            parts.push("Things you remember about them:\n" +
              memoriesRes.data.map((m: any) => `- [${m.category}] ${m.content}`).join("\n"));
          }
          if (summariesRes.data?.length) {
            parts.push("Recent conversation context (most recent first):\n" +
              summariesRes.data.map((s: any) => {
                const d = new Date(s.created_at).toLocaleDateString();
                return `- ${d}${s.emotional_tone ? ` (${s.emotional_tone})` : ""}: ${s.summary}`;
              }).join("\n"));
          }
          if (moodsRes.data?.length) {
            const avg = moodsRes.data.reduce((a: number, m: any) => a + m.mood, 0) / moodsRes.data.length;
            parts.push(`Recent mood (last 7 entries): average ${avg.toFixed(1)}/5. ` +
              moodsRes.data.slice(0, 3).map((m: any) => `${m.logged_at}: ${m.mood}/5${m.note ? ` (${m.note})` : ""}`).join("; "));
          }
          if (insightsRes.data?.length) {
            parts.push("Patterns you've noticed:\n" +
              insightsRes.data.map((i: any) => `- ${i.title}: ${i.description}`).join("\n"));
          }
          if (parts.length) {
            memoryContext = "\n\n=== WHAT YOU REMEMBER ABOUT THIS PERSON ===\n" + parts.join("\n\n") + "\n=== END MEMORY ===\n";
          }
        }
      } catch (memErr) {
        console.error("Memory fetch error (non-fatal):", memErr);
      }
    }

    // Analyze voice signals for emotional shifts
    let voiceContext = "";
    if (voiceSignals && typeof voiceSignals === "object") {
      const {
        wordsPerMinute = 0,
        longPauseCount = 0,
        hesitationCount = 0,
        trailingOff = false,
        repeatedWords = 0,
        totalWords = 0,
      } = voiceSignals;

      const cues: string[] = [];
      let distressLevel = 0; // 0-3

      if (totalWords >= 3) {
        if (wordsPerMinute > 0 && wordsPerMinute < 80) {
          cues.push("speaking slowly");
          distressLevel++;
        }
        if (wordsPerMinute > 180) {
          cues.push("speaking fast / pressured");
          distressLevel++;
        }
        if (longPauseCount >= 2) {
          cues.push(`${longPauseCount} long pauses (hesitation or heaviness)`);
          distressLevel++;
        }
        if (hesitationCount >= 2) {
          cues.push(`hesitation words used ${hesitationCount}x (uncertain or struggling to find words)`);
          distressLevel++;
        }
        if (trailingOff) {
          cues.push("voice trailed off (low energy / sadness)");
          distressLevel++;
        }
        if (repeatedWords >= 1) {
          cues.push("repeated words (emotional emphasis or distress)");
          distressLevel++;
        }
      }

      if (cues.length) {
        const tone = distressLevel >= 3 ? "HIGH" : distressLevel >= 1 ? "MODERATE" : "LOW";
        voiceContext = `\n\n=== VOICE SIGNALS (this message was spoken) ===
Detected cues: ${cues.join("; ")}
Emotional shift level: ${tone}

RESPONSE INSTRUCTIONS based on these cues:
- LEAD WITH EMPATHY. Do NOT jump to advice or problem-solving.
- First, gently validate what they might be feeling. Sit with it.
- Use softer, slower language. Shorter sentences.
- Only after warmth and acknowledgement, offer ONE small grounding suggestion — and only if it feels right.
- Do NOT mention that you analyzed their voice. Just respond like a friend who can hear them.
=== END VOICE SIGNALS ===\n`;
      }
    }

    const systemPrompt = BASE_PROMPT + memoryContext + voiceContext;

    const geminiMessages = messages.map((m: any) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.content }]
    }));

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse&key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: geminiMessages,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limited" }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required" }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(JSON.stringify({ error: `Google API Error (${response.status}): ${t}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
