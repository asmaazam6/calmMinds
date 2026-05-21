import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { format, subDays, startOfWeek, endOfWeek } from "date-fns";

interface WeeklyInsightsProps {
  userId: string;
}

const moodLabels: Record<number, string> = {
  1: "Really low",
  2: "Not great",
  3: "Okay",
  4: "Good",
  5: "Great",
};

const moodEmojis: Record<number, string> = {
  1: "😞",
  2: "😔",
  3: "😐",
  4: "🙂",
  5: "😊",
};

const WeeklyInsights = ({ userId }: WeeklyInsightsProps) => {
  const [moodAvg, setMoodAvg] = useState<number | null>(null);
  const [moodCount, setMoodCount] = useState(0);
  const [journalCount, setJournalCount] = useState(0);
  const [quizCount, setQuizCount] = useState(0);
  const [moodTrend, setMoodTrend] = useState<"up" | "down" | "same" | null>(null);
  const [topMood, setTopMood] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadInsights();
  }, [userId]);

  const loadInsights = async () => {
    const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd");
    const weekEnd = format(endOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd");
    const prevWeekStart = format(startOfWeek(subDays(new Date(), 7), { weekStartsOn: 1 }), "yyyy-MM-dd");
    const prevWeekEnd = format(endOfWeek(subDays(new Date(), 7), { weekStartsOn: 1 }), "yyyy-MM-dd");

    const [moodRes, prevMoodRes, journalRes, quizRes] = await Promise.all([
      supabase
        .from("mood_entries")
        .select("mood")
        .eq("user_id", userId)
        .gte("logged_at", weekStart)
        .lte("logged_at", weekEnd),
      supabase
        .from("mood_entries")
        .select("mood")
        .eq("user_id", userId)
        .gte("logged_at", prevWeekStart)
        .lte("logged_at", prevWeekEnd),
      supabase
        .from("journal_entries")
        .select("id")
        .eq("user_id", userId)
        .gte("created_at", weekStart),
      supabase
        .from("quiz_responses")
        .select("id")
        .eq("user_id", userId)
        .gte("created_at", weekStart),
    ]);

    const moods = (moodRes.data || []).map((m: any) => m.mood as number);
    const prevMoods = (prevMoodRes.data || []).map((m: any) => m.mood as number);

    setMoodCount(moods.length);
    setJournalCount(journalRes.data?.length || 0);
    setQuizCount(quizRes.data?.length || 0);

    if (moods.length > 0) {
      const avg = moods.reduce((a: number, b: number) => a + b, 0) / moods.length;
      setMoodAvg(Math.round(avg * 10) / 10);

      // Find most common mood
      const counts: Record<number, number> = {};
      moods.forEach((m: number) => { counts[m] = (counts[m] || 0) + 1; });
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      setTopMood(parseInt(top[0]));

      // Compare to last week
      if (prevMoods.length > 0) {
        const prevAvg = prevMoods.reduce((a: number, b: number) => a + b, 0) / prevMoods.length;
        if (avg > prevAvg + 0.3) setMoodTrend("up");
        else if (avg < prevAvg - 0.3) setMoodTrend("down");
        else setMoodTrend("same");
      }
    }

    setLoading(false);
  };

  if (loading) {
    return (
      <Card className="border-border/50">
        <CardContent className="pt-6 text-center text-muted-foreground">
          <p>Loading your weekly summary...</p>
        </CardContent>
      </Card>
    );
  }

  const hasData = moodCount > 0 || journalCount > 0 || quizCount > 0;

  if (!hasData) {
    return (
      <Card className="border-border/50">
        <CardContent className="pt-6 text-center space-y-2">
          <p className="text-muted-foreground text-sm">
            No activity this week yet. Log your mood, write in your journal, or take a quiz — your weekly summary will show up here.
          </p>
        </CardContent>
      </Card>
    );
  }

  const getTrendMessage = () => {
    if (moodTrend === "up") return "Your mood has been better than last week — that's great to see 💚";
    if (moodTrend === "down") return "Your mood has been a bit lower than last week. Be gentle with yourself — tough weeks happen.";
    if (moodTrend === "same") return "Your mood has been similar to last week.";
    return null;
  };

  const getEncouragement = () => {
    if (moodAvg && moodAvg >= 4) return "You're doing really well. Keep doing what works for you!";
    if (moodAvg && moodAvg >= 3) return "You're hanging in there. Remember to take breaks when you need them.";
    if (moodAvg && moodAvg < 3) return "It's been a tough week. You're still here, and that matters. Consider reaching out to someone you trust.";
    return "Keep checking in with yourself — it helps more than you think.";
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/50">
        <CardHeader className="pb-2">
          <CardTitle className="font-display text-lg">This Week's Summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            <div className="text-center p-3 rounded-xl bg-primary/5 border border-primary/10">
              <p className="text-2xl font-semibold text-foreground">{moodCount}</p>
              <p className="text-xs text-muted-foreground">Mood logs</p>
            </div>
            <div className="text-center p-3 rounded-xl bg-primary/5 border border-primary/10">
              <p className="text-2xl font-semibold text-foreground">{journalCount}</p>
              <p className="text-xs text-muted-foreground">Journal entries</p>
            </div>
            <div className="text-center p-3 rounded-xl bg-primary/5 border border-primary/10">
              <p className="text-2xl font-semibold text-foreground">{quizCount}</p>
              <p className="text-xs text-muted-foreground">Quizzes taken</p>
            </div>
          </div>

          {/* Mood insights */}
          {moodAvg !== null && (
            <div className="space-y-3 p-4 rounded-xl bg-muted/30 border border-border/30">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{moodEmojis[Math.round(moodAvg)] || "😐"}</span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Average mood: {moodAvg} / 5
                  </p>
                  {topMood && (
                    <p className="text-xs text-muted-foreground">
                      Most common: {moodEmojis[topMood]} {moodLabels[topMood]}
                    </p>
                  )}
                </div>
              </div>

              {getTrendMessage() && (
                <p className="text-sm text-muted-foreground">{getTrendMessage()}</p>
              )}
            </div>
          )}

          {/* Encouragement */}
          <div className="p-4 rounded-xl bg-primary/5 border border-primary/10">
            <p className="text-sm text-foreground">{getEncouragement()}</p>
          </div>

          {/* Activity note */}
          {journalCount > 0 && (
            <p className="text-xs text-muted-foreground">
              You wrote {journalCount} journal {journalCount === 1 ? "entry" : "entries"} this week. Writing helps you process feelings — keep it up.
            </p>
          )}
          {quizCount > 0 && (
            <p className="text-xs text-muted-foreground">
              You took {quizCount} {quizCount === 1 ? "quiz" : "quizzes"} this week. Self-awareness is the first step to feeling better.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default WeeklyInsights;
