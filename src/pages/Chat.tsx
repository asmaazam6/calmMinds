import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, Loader2, Menu, Copy, Pencil, RefreshCw, Square, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import VoiceInputButton, { type VoiceSignals } from "@/components/VoiceInputButton";
import VoiceWaveform from "@/components/VoiceWaveform";
import ConversationSidebar from "@/components/ConversationSidebar";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "framer-motion";

type Msg = { role: "user" | "assistant"; content: string };

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;

const Chat = () => {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [editingText, setEditingText] = useState("");
  const voiceSignalsRef = useRef<VoiceSignals | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/login"); return; }
      setUserId(session.user.id);
    };
    init();
  }, [navigate]);

  const loadConversation = useCallback(async (convId: string) => {
    setConversationId(convId);
    const { data: msgs } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true });
    if (msgs) setMessages(msgs as Msg[]);
  }, []);

  const startNewConversation = useCallback(() => {
    setMessages([]);
    setConversationId(null);
    setEditingIndex(null);
  }, []);

  const ensureConversation = async (): Promise<string> => {
    if (conversationId) return conversationId;
    if (!userId) throw new Error("Not authenticated");
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: userId })
      .select("id")
      .single();
    if (error || !data) throw new Error("Failed to create conversation");
    setConversationId(data.id);
    return data.id;
  };

  const saveMessage = async (convId: string, role: string, content: string) => {
    await supabase.from("chat_messages").insert({ conversation_id: convId, role, content });
    await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Core streaming function. `convoMessages` is the conversation passed to the AI.
  // `persistUserText` (if set) is saved to DB as a new user message before streaming.
  const streamAssistant = async (convoMessages: Msg[], persistUserText?: string) => {
    setIsLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let assistantSoFar = "";

    try {
      const convId = await ensureConversation();
      if (persistUserText) await saveMessage(convId, "user", persistUserText);

      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({ messages: convoMessages, userId, voiceSignals: voiceSignalsRef.current }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        let errorMsg = "Something went wrong. Please try again.";
        try {
          const errData = await resp.json();
          if (errData.error) errorMsg = errData.error;
        } catch (e) {}

        if (resp.status === 429) toast.error("Too many requests. Please wait a moment.");
        else if (resp.status === 402) toast.error("Service temporarily unavailable.");
        else toast.error(errorMsg);
        return;
      }

      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      let textBuffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        textBuffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = textBuffer.indexOf("\n")) !== -1) {
          let line = textBuffer.slice(0, newlineIndex);
          textBuffer = textBuffer.slice(newlineIndex + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;
          try {
            const parsed = JSON.parse(jsonStr);
            const content = (parsed.choices?.[0]?.delta?.content) || (parsed.candidates?.[0]?.content?.parts?.[0]?.text) as string | undefined;
            if (content) {
              assistantSoFar += content;
              setMessages((prev) => {
                const last = prev[prev.length - 1];
                if (last?.role === "assistant") {
                  return prev.map((m, i) => i === prev.length - 1 ? { ...m, content: assistantSoFar } : m);
                }
                return [...prev, { role: "assistant", content: assistantSoFar }];
              });
            }
          } catch {
            textBuffer = line + "\n" + textBuffer;
            break;
          }
        }
      }

      if (assistantSoFar) {
        await saveMessage(convId, "assistant", assistantSoFar);
        const totalMsgs = convoMessages.length + 1;
        if (totalMsgs >= 4 && totalMsgs % 4 === 0) {
          supabase.auth.getSession().then(({ data: { session } }) => {
            fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-memories`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
              },
              body: JSON.stringify({ conversationId: convId }),
            }).catch((e) => console.error("Memory extraction failed:", e));
          });
        }
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        // Persist whatever was streamed so far so the partial reply isn't lost
        if (assistantSoFar && conversationId) {
          await saveMessage(conversationId, "assistant", assistantSoFar);
        }
        toast.message("Stopped");
      } else {
        toast.error("Could not connect. Please check your connection.");
      }
    } finally {
      voiceSignalsRef.current = null;
      abortRef.current = null;
      setIsLoading(false);
    }
  };

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isLoading) return;
    const userMsg: Msg = { role: "user", content: text };
    const allMessages = [...messages, userMsg];
    setMessages(allMessages);
    setInput("");
    await streamAssistant(allMessages, text);
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
  };

  const regenerate = async () => {
    if (isLoading) return;
    // Find the last assistant message and the conversation up to (but not including) it
    let lastAssistantIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") { lastAssistantIdx = i; break; }
    }
    if (lastAssistantIdx === -1) return;
    const baseMessages = messages.slice(0, lastAssistantIdx);
    setMessages(baseMessages);
    await streamAssistant(baseMessages);
  };

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setEditingText(messages[index].content);
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditingText("");
  };

  const submitEdit = async () => {
    if (editingIndex === null || isLoading) return;
    const text = editingText.trim();
    if (!text) return;
    // Truncate from the edited message onward, replace with new content, then re-ask
    const newMessages: Msg[] = [
      ...messages.slice(0, editingIndex),
      { role: "user", content: text },
    ];
    setMessages(newMessages);
    setEditingIndex(null);
    setEditingText("");
    await streamAssistant(newMessages, text);
  };

  const copyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleVoiceTranscript = (text: string, signals?: VoiceSignals) => {
    if (text) setInput((prev) => (prev ? prev + " " + text : text));
    if (signals) voiceSignalsRef.current = signals;
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <ConversationSidebar
        userId={userId}
        currentConversationId={conversationId}
        onSelectConversation={loadConversation}
        onNewConversation={startNewConversation}
        onClose={() => setSidebarOpen(false)}
        open={sidebarOpen}
      />

      <div className="flex-1 flex flex-col pt-16 max-w-2xl mx-auto w-full">
        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4 relative">
          <div className="flex justify-between mb-2">
            <Button variant="ghost" size="sm" onClick={() => setSidebarOpen(true)} className="text-muted-foreground hover:text-foreground">
              <Menu className="w-4 h-4 mr-1" /> History
            </Button>
          </div>

          {messages.length === 0 && (
            <div className="text-center py-20 space-y-4">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto animate-breathe">
                <span className="text-2xl">🌿</span>
              </div>
              <h2 className="font-display text-2xl font-semibold text-foreground">How are you feeling?</h2>
              <p className="text-muted-foreground max-w-sm mx-auto">
                This is a safe place. Share whatever is on your mind — I'm here to listen.
              </p>
            </div>
          )}

          <AnimatePresence>
            {messages.map((msg, i) => {
              const isUser = msg.role === "user";
              const isLastAssistant =
                msg.role === "assistant" && i === messages.length - 1 && !isLoading;
              const isEditing = editingIndex === i;

              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className={`group flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-br-md"
                        : "bg-card border border-border/50 text-card-foreground rounded-bl-md"
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2 min-w-[260px]">
                        <Textarea
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="min-h-[80px] resize-none rounded-lg bg-background/20 text-primary-foreground placeholder:text-primary-foreground/60 border-primary-foreground/20"
                          autoFocus
                        />
                        <div className="flex gap-2 justify-end">
                          <Button size="sm" variant="ghost" onClick={cancelEdit}
                            className="h-7 px-2 text-primary-foreground hover:bg-primary-foreground/10">
                            <X className="w-3 h-3 mr-1" /> Cancel
                          </Button>
                          <Button size="sm" onClick={submitEdit} disabled={!editingText.trim()}
                            className="h-7 px-2 bg-primary-foreground text-primary hover:bg-primary-foreground/90">
                            <Check className="w-3 h-3 mr-1" /> Send
                          </Button>
                        </div>
                      </div>
                    ) : msg.role === "assistant" ? (
                      <div className="prose prose-sm max-w-none text-card-foreground [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80 [&_hr]:border-border/30 [&_hr]:my-3 [&_strong]:text-card-foreground">
                        <ReactMarkdown
                          components={{
                            a: ({ href, children }) => (
                              <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
                            ),
                          }}
                        >{msg.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>

                  {/* Action bar */}
                  {!isEditing && (
                    <div
                      className={`flex gap-1 mt-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${
                        isUser ? "justify-end" : "justify-start"
                      }`}
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => copyMessage(msg.content)}
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        title="Copy"
                      >
                        <Copy className="w-3 h-3" />
                      </Button>
                      {isUser && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => startEdit(i)}
                          disabled={isLoading}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Edit & resend"
                        >
                          <Pencil className="w-3 h-3" />
                        </Button>
                      )}
                      {isLastAssistant && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={regenerate}
                          disabled={isLoading}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Regenerate"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </Button>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
            <div className="flex justify-start">
              <div className="bg-card border border-border/50 rounded-2xl rounded-bl-md px-4 py-3">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="border-t border-border/50 p-4">
          <div className="flex gap-2 items-end">
            <VoiceInputButton
              onTranscript={handleVoiceTranscript}
              disabled={isLoading}
              onListeningChange={setIsRecording}
            />
            {isRecording ? (
              <div className="flex-1">
                <VoiceWaveform active={isRecording} />
              </div>
            ) : (
              <Textarea
                placeholder="Share what's on your mind..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                className="min-h-[44px] max-h-32 resize-none rounded-xl border-border/50 bg-card/50"
                rows={1}
                disabled={isLoading}
              />
            )}
            {isLoading ? (
              <Button
                variant="destructive"
                size="icon"
                onClick={stopStreaming}
                className="shrink-0 h-11 w-11"
                title="Stop"
              >
                <Square className="w-4 h-4 fill-current" />
              </Button>
            ) : (
              <Button
                variant="calm"
                size="icon"
                onClick={sendMessage}
                disabled={!input.trim()}
                className="shrink-0 h-11 w-11"
                title="Send"
              >
                <Send className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Chat;
