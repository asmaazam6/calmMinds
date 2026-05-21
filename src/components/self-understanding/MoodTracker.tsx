import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { format, subDays } from "date-fns";

const moods = [
  { value: 1, emoji: "😞", label: "Really low" },
  { value: 2, emoji: "😔", label: "Not great" },
  { value: 3, emoji: "😐", label: "Okay" },
  { value: 4, emoji: "🙂", label: "Good" },
  { value: 5, emoji: "😊", label: "Great" },
];

interface MoodEntry {
  id: string;
  mood: number;
  note: string | null;
  logged_at: string;
  created_at: string;
}

interface MoodTrackerProps {
  userId: string;
}

const MoodTracker = ({ userId }: MoodTrackerProps) => {
  const [selectedMood, setSelectedMood] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState<MoodEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [todayLogged, setTodayLogged] = useState(false);

  useEffect(() => {
    loadEntries();
  }, [userId]);

  const loadEntries = async () => {
    const { data } = await supabase
      .from("mood_entries")
      .select("*")
      .eq("user_id", userId)
      .order("logged_at", { ascending: false })
      .limit(30);
    if (data) {
      setEntries(data as MoodEntry[]);
      const today = format(new Date(), "yyyy-MM-dd");
      setTodayLogged(data.some((e) => e.logged_at === today));
    }
  };

  const saveMood = async () => {
    if (!selectedMood) return;
    setSaving(true);
    const { error } = await supabase.from("mood_entries").insert({
      user_id: userId,
      mood: selectedMood,
      note: note.trim() || null,
    });
    if (error) {
      toast.error("Could not save. Please try again.");
    } else {
      toast.success("Mood logged 💚");
      setSelectedMood(null);
      setNote("");
      loadEntries();
    }
    setSaving(false);
  };

  // Simple bar chart for last 14 days
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const date = subDays(new Date(), 13 - i);
    const dateStr = format(date, "yyyy-MM-dd");
    const entry = entries.find((e) => e.logged_at === dateStr);
    return { date: dateStr, day: format(date, "EEE"), mood: entry?.mood ?? 0 };
  });

  return (
    <div className="space-y-6">
      {/* Log mood */}
      {!todayLogged ? (
        <Card className="border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-lg">How are you feeling today?</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-center gap-3">
              {moods.map((m) => (
                <button
                  key={m.value}
                  onClick={() => setSelectedMood(m.value)}
                  className={`flex flex-col items-center gap-1 p-3 rounded-xl transition-all ${
                    selectedMood === m.value
                      ? "bg-primary/15 scale-110 ring-2 ring-primary/30"
                      : "hover:bg-muted"
                  }`}
                >
                  <span className="text-2xl">{m.emoji}</span>
                  <span className="text-xs text-muted-foreground">{m.label}</span>
                </button>
              ))}
            </div>
            {selectedMood && (
              <>
                <Textarea
                  placeholder="What's on your mind? (optional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="rounded-xl resize-none"
                  rows={2}
                />
                <Button variant="calm" onClick={saveMood} disabled={saving} className="w-full">
                  {saving ? "Saving..." : "Log my mood"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border/50">
          <CardContent className="pt-4 text-center text-muted-foreground">
            <p>✅ You've already logged your mood today. Come back tomorrow!</p>
          </CardContent>
        </Card>
      )}

      {/* Mood history chart */}
      <Card className="border-border/50">
        <CardHeader className="pb-2">
          <CardTitle className="font-display text-lg">Last 2 Weeks</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end justify-between gap-1 h-32">
            {last14.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                <div className="w-full flex flex-col items-center justify-end h-24">
                  {d.mood > 0 ? (
                    <div
                      className="w-full max-w-[24px] rounded-t-md bg-primary/70 transition-all"
                      style={{ height: `${(d.mood / 5) * 100}%` }}
                      title={`${moods[d.mood - 1]?.label} — ${d.date}`}
                    />
                  ) : (
                    <div className="w-full max-w-[24px] h-1 rounded bg-muted" />
                  )}
                </div>
                <span className="text-[10px] text-muted-foreground">{d.day.charAt(0)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Recent entries */}
      {entries.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-lg">Recent Entries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {entries.slice(0, 7).map((e) => (
              <div key={e.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/50">
                <span className="text-xl">{moods[e.mood - 1]?.emoji}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">{format(new Date(e.logged_at), "MMM d, yyyy")}</p>
                  {e.note && <p className="text-sm text-foreground mt-0.5">{e.note}</p>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default MoodTracker;
