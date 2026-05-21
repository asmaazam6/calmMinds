import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import VoiceInputButton from "@/components/VoiceInputButton";
import VoiceWaveform from "@/components/VoiceWaveform";

const allPrompts = [
  "What happened today that affected how you feel?",
  "What thoughts came up when you felt that way?",
  "Is there another way to look at this situation?",
  "What would you tell a friend going through the same thing?",
  "What's one small thing that went well today?",
  "What are you grateful for right now, even if it's small?",
  "What's been on your mind the most this week?",
  "When you feel worried, what exactly are you afraid will happen?",
  "What's something you keep telling yourself that might not be true?",
  "If this problem was solved, how would your life feel different?",
  "What do you need right now that you're not getting?",
  "Write about a time you handled something hard — how did you get through it?",
  "What made you smile recently, even a little?",
  "What's one thing you wish someone understood about you?",
  "If you could change one thing about today, what would it be?",
  "What does a good day look like for you?",
  "What's something kind you did for yourself recently?",
  "Who do you feel safest with, and why?",
  "What would you do if you weren't afraid?",
  "What's draining your energy the most right now?",
  "What are you holding onto that you could let go of?",
  "Write about something you're proud of, no matter how small.",
  "How are you really feeling right now — not the answer you'd give others?",
  "What would make tomorrow a little better than today?",
];

// Get 3 prompts for today based on the date (changes daily)
function getTodayPrompts(): string[] {
  const dateStr = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash + dateStr.charCodeAt(i)) | 0;
  }
  const indices: number[] = [];
  let h = Math.abs(hash);
  while (indices.length < 3) {
    const idx = h % allPrompts.length;
    if (!indices.includes(idx)) indices.push(idx);
    h = ((h * 31 + 7) | 0) >>> 0;
  }
  return indices.map((i) => allPrompts[i]);
}

interface JournalEntry {
  id: string;
  title: string | null;
  content: string;
  prompt: string | null;
  created_at: string;
}

interface JournalingProps {
  userId: string;
}

const Journaling = ({ userId }: JournalingProps) => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selectedPrompt, setSelectedPrompt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const todayPrompts = useMemo(() => getTodayPrompts(), []);

  useEffect(() => {
    loadEntries();
  }, [userId]);

  const loadEntries = async () => {
    const { data } = await supabase
      .from("journal_entries")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) setEntries(data as JournalEntry[]);
  };

  const saveEntry = async () => {
    if (!content.trim()) return;
    setSaving(true);
    const { error } = await supabase.from("journal_entries").insert({
      user_id: userId,
      title: title.trim() || null,
      content: content.trim(),
      prompt: selectedPrompt || null,
    });
    if (error) {
      toast.error("Could not save. Please try again.");
    } else {
      toast.success("Journal entry saved 💚");
      setTitle("");
      setContent("");
      setSelectedPrompt(null);
      loadEntries();
    }
    setSaving(false);
  };

  const deleteEntry = async (id: string) => {
    await supabase.from("journal_entries").delete().eq("id", id);
    toast.success("Entry deleted");
    loadEntries();
  };

  return (
    <div className="space-y-6">
      {/* Write */}
      <Card className="border-border/50">
        <CardHeader className="pb-2">
          <CardTitle className="font-display text-lg">Write it out</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Today's prompt options */}
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground font-medium">Pick a prompt for today:</p>
            <div className="space-y-2">
              {todayPrompts.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedPrompt(selectedPrompt === prompt ? null : prompt)}
                  className={`w-full text-left p-3 rounded-xl border text-sm transition-colors ${
                    selectedPrompt === prompt
                      ? "border-primary/40 bg-primary/5 text-foreground"
                      : "border-border/30 text-muted-foreground hover:bg-muted/30"
                  }`}
                >
                  "{prompt}"
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Or just write freely — no prompt needed
            </p>
          </div>

          <Input
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl"
          />
          <div className="flex gap-2 items-start">
            <div className="flex-1">
              {isRecording ? (
                <VoiceWaveform active={isRecording} className="h-[120px]" bars={32} />
              ) : (
                <Textarea
                  placeholder="Start writing or tap the mic to speak... No one will see this but you."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="rounded-xl resize-none min-h-[120px] w-full"
                  rows={5}
                />
              )}
            </div>
            <VoiceInputButton
              onTranscript={(text) => {
                if (!text) return;
                setContent((prev) => (prev ? prev.trimEnd() + " " + text : text));
              }}
              disabled={saving}
              onListeningChange={setIsRecording}
            />
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            💡 Tip: Tap the mic to journal by voice — your words will be transcribed here.
          </p>
          <Button variant="calm" onClick={saveEntry} disabled={!content.trim() || saving} className="w-full">
            {saving ? "Saving..." : "Save entry"}
          </Button>
        </CardContent>
      </Card>

      {/* Past entries */}
      {entries.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-lg">Your Journal</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {entries.map((e) => (
              <div
                key={e.id}
                className="p-3 rounded-xl border border-border/30 hover:bg-muted/30 cursor-pointer transition-colors"
                onClick={() => setExpandedId(expandedId === e.id ? null : e.id)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {e.title || format(new Date(e.created_at), "MMM d, yyyy")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(e.created_at), "MMM d, yyyy · h:mm a")}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={(ev) => { ev.stopPropagation(); deleteEntry(e.id); }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
                {expandedId === e.id && (
                  <div className="mt-3 space-y-2">
                    {e.prompt && (
                      <p className="text-xs text-primary/70 italic">Prompt: "{e.prompt}"</p>
                    )}
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{e.content}</p>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Journaling;
