import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, MessageCircle, Trash2, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface Conversation {
  id: string;
  created_at: string;
  updated_at: string;
  preview?: string;
}

interface ConversationSidebarProps {
  userId: string | null;
  currentConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onClose: () => void;
  open: boolean;
}

const ConversationSidebar = ({
  userId,
  currentConversationId,
  onSelectConversation,
  onNewConversation,
  onClose,
  open,
}: ConversationSidebarProps) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);

  useEffect(() => {
    if (!userId || !open) return;
    loadConversations();
  }, [userId, open, currentConversationId]);

  const loadConversations = async () => {
    if (!userId) return;
    const { data: convos } = await supabase
      .from("conversations")
      .select("id, created_at, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (!convos) return;

    // Get first message of each conversation as preview
    const withPreviews = await Promise.all(
      convos.map(async (c) => {
        const { data: msgs } = await supabase
          .from("chat_messages")
          .select("content")
          .eq("conversation_id", c.id)
          .eq("role", "user")
          .order("created_at", { ascending: true })
          .limit(1);
        return { ...c, preview: msgs?.[0]?.content?.slice(0, 50) || "New conversation" };
      })
    );

    setConversations(withPreviews);
  };

  const deleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await supabase.from("chat_messages").delete().eq("conversation_id", id);
    await supabase.from("conversations").delete().eq("id", id);
    if (currentConversationId === id) onNewConversation();
    loadConversations();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="w-72 bg-card border-r border-border/50 flex flex-col h-full shadow-xl">
        <div className="p-4 border-b border-border/50 flex items-center justify-between">
          <h3 className="font-display font-semibold text-foreground">Past Conversations</h3>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-3">
          <Button variant="calm-outline" size="sm" className="w-full" onClick={() => { onNewConversation(); onClose(); }}>
            <Plus className="w-4 h-4 mr-1" /> New conversation
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => { onSelectConversation(c.id); onClose(); }}
                className={`w-full text-left p-3 rounded-xl text-sm transition-colors group flex items-start gap-2 ${
                  c.id === currentConversationId
                    ? "bg-primary/10 text-foreground"
                    : "hover:bg-muted/50 text-muted-foreground"
                }`}
              >
                <MessageCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="truncate">{c.preview}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatDistanceToNow(new Date(c.updated_at), { addSuffix: true })}
                  </p>
                </div>
                <button
                  onClick={(e) => deleteConversation(c.id, e)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:text-destructive"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </button>
            ))}
            {conversations.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-8">No conversations yet</p>
            )}
          </div>
        </ScrollArea>
      </div>
      <div className="flex-1 bg-black/30" onClick={onClose} />
    </div>
  );
};

export default ConversationSidebar;
