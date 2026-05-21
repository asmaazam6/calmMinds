import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Brain, Sparkles, Trash2, Pencil, RefreshCw, Plus, Check, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

type Memory = {
  id: string;
  category: string;
  content: string;
  importance: number;
  created_at: string;
};

type Insight = {
  id: string;
  insight_type: string;
  title: string;
  description: string;
  created_at: string;
};

type Summary = {
  id: string;
  summary: string;
  emotional_tone: string | null;
  key_topics: string[];
  created_at: string;
};

const CATEGORIES = ["family", "relationships", "work", "school", "health", "hobbies", "fears", "goals", "preferences", "struggles", "strengths", "general"];

const Memory = () => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newContent, setNewContent] = useState("");
  const [newCategory, setNewCategory] = useState("general");

  const load = useCallback(async (uid: string) => {
    const [m, i, s, p] = await Promise.all([
      supabase.from("user_memories").select("*").eq("user_id", uid).order("importance", { ascending: false }),
      supabase.from("pattern_insights").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      supabase.from("chat_summaries").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(20),
      supabase.from("profiles").select("memory_enabled").eq("user_id", uid).maybeSingle(),
    ]);
    setMemories((m.data as Memory[]) || []);
    setInsights((i.data as Insight[]) || []);
    setSummaries((s.data as Summary[]) || []);
    if (p.data) setMemoryEnabled(p.data.memory_enabled !== false);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/login"); return; }
      setUserId(session.user.id);
      await load(session.user.id);
    })();
  }, [navigate, load]);

  const toggleMemory = async (enabled: boolean) => {
    if (!userId) return;
    setMemoryEnabled(enabled);
    await supabase.from("profiles").update({ memory_enabled: enabled }).eq("user_id", userId);
    toast.success(enabled ? "Memory turned on" : "Memory turned off");
  };

  const deleteMemory = async (id: string) => {
    await supabase.from("user_memories").delete().eq("id", id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
    toast.success("Memory removed");
  };

  const startEdit = (m: Memory) => {
    setEditingId(m.id);
    setEditText(m.content);
  };

  const saveEdit = async (id: string) => {
    const text = editText.trim();
    if (!text) return;
    await supabase.from("user_memories").update({ content: text }).eq("id", id);
    setMemories((prev) => prev.map((m) => m.id === id ? { ...m, content: text } : m));
    setEditingId(null);
    toast.success("Updated");
  };

  const addMemory = async () => {
    const text = newContent.trim();
    if (!text || !userId) return;
    const { data, error } = await supabase.from("user_memories").insert({
      user_id: userId, category: newCategory, content: text, importance: 7, source: "manual",
    }).select().single();
    if (error) { toast.error("Could not add"); return; }
    setMemories((prev) => [data as Memory, ...prev]);
    setNewContent("");
    setNewCategory("general");
    setAdding(false);
    toast.success("Memory saved");
  };

  const clearAll = async () => {
    if (!userId) return;
    if (!confirm("Delete every memory CalmMinds has about you? This cannot be undone.")) return;
    await Promise.all([
      supabase.from("user_memories").delete().eq("user_id", userId),
      supabase.from("chat_summaries").delete().eq("user_id", userId),
      supabase.from("pattern_insights").delete().eq("user_id", userId),
    ]);
    setMemories([]); setInsights([]); setSummaries([]);
    toast.success("All memories cleared");
  };

  const analyzePatterns = async () => {
    if (!userId) return;
    setAnalyzing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-patterns`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({}),
      });
      const data = await resp.json();
      if (data.message) toast.info(data.message);
      else toast.success("Patterns updated");
      await load(userId);
    } catch {
      toast.error("Could not analyze patterns");
    }
    setAnalyzing(false);
  };

  if (!userId) return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 pt-20 pb-8 px-4 max-w-3xl mx-auto w-full space-y-6">
        <div className="text-center space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground flex items-center justify-center gap-2">
            <Brain className="w-5 h-5 text-primary" />
            Your Memory
          </h1>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto">
            Things CalmMinds remembers about you so it can be a real friend over time — not just one chat. You're in full control. 💚
          </p>
        </div>

        <Card className="p-4 flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="mem-toggle" className="text-sm font-medium">Long-term memory</Label>
            <p className="text-xs text-muted-foreground">When on, CalmMinds learns and remembers things across conversations.</p>
          </div>
          <Switch id="mem-toggle" checked={memoryEnabled} onCheckedChange={toggleMemory} />
        </Card>

        <Tabs defaultValue="memories" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="memories" className="text-xs sm:text-sm">
              Memories ({memories.length})
            </TabsTrigger>
            <TabsTrigger value="patterns" className="text-xs sm:text-sm">
              Patterns ({insights.length})
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs sm:text-sm">
              Chats ({summaries.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="memories" className="mt-4 space-y-3">
            <div className="flex gap-2">
              <Button variant="calm-outline" size="sm" onClick={() => setAdding((v) => !v)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Add a memory
              </Button>
              {memories.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearAll} className="text-destructive hover:text-destructive">
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Clear all
                </Button>
              )}
            </div>

            <AnimatePresence>
              {adding && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                  <Card className="p-4 space-y-3">
                    <Textarea
                      placeholder="e.g. I have a sister named Mia who I'm close to"
                      value={newContent}
                      onChange={(e) => setNewContent(e.target.value)}
                      rows={2}
                    />
                    <div className="flex flex-wrap gap-1">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          onClick={() => setNewCategory(c)}
                          className={`text-xs px-2 py-1 rounded-full border transition-colors ${
                            newCategory === c ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border/50 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2 justify-end">
                      <Button variant="ghost" size="sm" onClick={() => { setAdding(false); setNewContent(""); }}>Cancel</Button>
                      <Button variant="calm" size="sm" onClick={addMemory} disabled={!newContent.trim()}>Save</Button>
                    </div>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>

            {memories.length === 0 && !adding && (
              <Card className="p-8 text-center space-y-2">
                <Sparkles className="w-8 h-8 text-primary/40 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  No memories yet. Chat with CalmMinds and it'll start remembering important things about you.
                </p>
              </Card>
            )}

            <div className="space-y-2">
              {memories.map((m) => (
                <Card key={m.id} className="p-3">
                  <div className="flex items-start gap-3">
                    <Badge variant="secondary" className="capitalize text-xs shrink-0 mt-0.5">{m.category}</Badge>
                    <div className="flex-1 min-w-0">
                      {editingId === m.id ? (
                        <Textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={2} className="text-sm" />
                      ) : (
                        <p className="text-sm text-foreground break-words">{m.content}</p>
                      )}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {editingId === m.id ? (
                        <>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => saveEdit(m.id)}>
                            <Check className="w-3.5 h-3.5 text-primary" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingId(null)}>
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => startEdit(m)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMemory(m.id)}>
                            <Trash2 className="w-3.5 h-3.5 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="patterns" className="mt-4 space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-xs text-muted-foreground">Patterns from the last 30 days</p>
              <Button variant="calm-outline" size="sm" onClick={analyzePatterns} disabled={analyzing}>
                {analyzing ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1" />}
                Analyze now
              </Button>
            </div>

            {insights.length === 0 ? (
              <Card className="p-8 text-center space-y-2">
                <Sparkles className="w-8 h-8 text-primary/40 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  No patterns detected yet. Track your mood, journal, and chat for a few days, then click "Analyze now".
                </p>
              </Card>
            ) : (
              <div className="space-y-2">
                {insights.map((i) => (
                  <Card key={i.id} className="p-4 space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-xs capitalize">{i.insight_type.replace("_", " ")}</Badge>
                    </div>
                    <h3 className="font-medium text-foreground text-sm">{i.title}</h3>
                    <p className="text-sm text-muted-foreground">{i.description}</p>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-4 space-y-2">
            {summaries.length === 0 ? (
              <Card className="p-8 text-center space-y-2">
                <Sparkles className="w-8 h-8 text-primary/40 mx-auto" />
                <p className="text-sm text-muted-foreground">No conversation summaries yet.</p>
              </Card>
            ) : (
              summaries.map((s) => (
                <Card key={s.id} className="p-3 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{new Date(s.created_at).toLocaleDateString()}</span>
                    {s.emotional_tone && <Badge variant="secondary" className="text-xs capitalize">{s.emotional_tone}</Badge>}
                  </div>
                  <p className="text-sm text-foreground">{s.summary}</p>
                  {s.key_topics?.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {s.key_topics.map((t, idx) => (
                        <span key={idx} className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{t}</span>
                      ))}
                    </div>
                  )}
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Memory;
