import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Send, Heart, Flag, Users, ArrowLeft, ShieldAlert, MessageCircle, X, Bell, Settings, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import Navbar from "@/components/Navbar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";

interface Profile {
  anonymous_name: string;
  display_name: string;
  avatar_url: string | null;
  trust_score: number;
  account_status: string;
}

interface Group {
  id: string;
  topic: string;
  rules: string;
}

interface Message {
  id: string;
  content: string;
  created_at: string;
  status: string;
  user_id: string;
  parent_id: string | null;
  profiles: Profile;
}

interface Notification {
  id: string;
  content: string;
  read: boolean;
  created_at: string;
}

const SupportGroups = () => {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [userId, setUserId] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [reportReason, setReportReason] = useState("harassment");
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Profile Settings State
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editAvatarUrl, setEditAvatarUrl] = useState("");

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/login"); return; }
      setUserId(session.user.id);

      const { data: profile } = await supabase
        .from("profiles")
        .select("anonymous_name, display_name, avatar_url, trust_score, account_status")
        .eq("user_id", session.user.id)
        .single();
        
      if (profile) {
        setUserProfile(profile as Profile);
        setEditName(profile.display_name || profile.anonymous_name || "");
        setEditAvatarUrl(profile.avatar_url || "");
      }

      loadGroups();
      loadNotifications(session.user.id);
    };
    init();
  }, [navigate]);

  useEffect(() => {
    if (userId) {
      const notifChannel = supabase.channel('user_notifications')
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
          loadNotifications(userId);
          toast.success("New notification! Someone replied to you.");
        })
        .subscribe();
        
      return () => { supabase.removeChannel(notifChannel); };
    }
  }, [userId]);

  useEffect(() => {
    if (selectedGroup) {
      loadMessages(selectedGroup.id);
      
      if (userId) {
        supabase.from("group_members").insert({ group_id: selectedGroup.id, user_id: userId }).then();
      }
      
      const channel = supabase.channel(`group_${selectedGroup.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "group_messages", filter: `group_id=eq.${selectedGroup.id}` }, () => {
          loadMessages(selectedGroup.id);
        })
        .subscribe();
        
      return () => { supabase.removeChannel(channel); };
    }
  }, [selectedGroup, userId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadGroups = async () => {
    const { data } = await supabase.from("support_groups").select("*").order("created_at", { ascending: true });
    if (data) setGroups(data);
  };

  const loadNotifications = async (uid: string) => {
    const { data } = await supabase.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(10);
    if (data) setNotifications(data);
  };

  const loadMessages = async (groupId: string) => {
    const { data } = await supabase
      .from("group_messages")
      .select(`
        id, content, created_at, status, user_id, parent_id,
        profiles!inner(anonymous_name, display_name, avatar_url, trust_score, account_status)
      `)
      .eq("group_id", groupId)
      .eq("status", "visible")
      .order("created_at", { ascending: true });
      
    if (data) setMessages(data as unknown as Message[]);
  };

  const markNotificationsRead = async () => {
    if (!userId) return;
    await supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
    setNotifications(notifications.map(n => ({ ...n, read: true })));
  };

  const updateProfile = async () => {
    if (!userId) return;
    const { error } = await supabase.from('profiles').update({
      display_name: editName,
      avatar_url: editAvatarUrl
    }).eq('user_id', userId);

    if (error) {
       toast.error("Failed to update profile");
    } else {
       toast.success("Profile updated! The chat will now use your new name and photo.");
       setUserProfile(prev => prev ? { ...prev, display_name: editName, avatar_url: editAvatarUrl } : null);
       if (selectedGroup) loadMessages(selectedGroup.id);
       setIsProfileOpen(false);
    }
  };

  const generateRandomAvatar = () => {
    const seed = Math.random().toString(36).substring(7);
    setEditAvatarUrl(`https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`);
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !selectedGroup || !userId || !userProfile) return;
    
    if (userProfile.account_status === "banned" || userProfile.account_status === "restricted") {
      toast.error("Your account is restricted from posting.");
      return;
    }
    
    if (userProfile.trust_score < 0) {
      toast.error("You are in limited trust mode. Cannot send messages yet.");
      return;
    }

    const { error } = await supabase.from("group_messages").insert({
      group_id: selectedGroup.id,
      user_id: userId,
      content: newMessage.trim(),
      parent_id: replyingTo ? replyingTo.id : null
    });

    if (error) { 
      toast.error("Could not send message. It may have been blocked by our filters."); 
      console.error(error);
    } else {
      setNewMessage("");
      setReplyingTo(null);
    }
  };

  const reportMessage = async () => {
    if (!reportingMessageId || !userId) return;
    
    const { error } = await supabase.from("message_reports").insert({
      message_id: reportingMessageId,
      reporter_user_id: userId,
      reason: reportReason
    });
    
    if (error) {
      if (error.code === "23505") { 
        toast.error("You have already reported this message.");
      } else {
        toast.error("Could not submit report.");
      }
    } else {
      toast.success("Report submitted to moderators.");
      if (selectedGroup) loadMessages(selectedGroup.id);
    }
    
    setIsReportOpen(false);
    setReportingMessageId(null);
  };

  const deleteMessage = async (msgId: string) => {
    if (!confirm("Are you sure you want to delete this message? This cannot be undone.")) return;
    
    // Optimistically remove from UI to make it feel instant
    setMessages(prev => prev.filter(m => m.id !== msgId && m.parent_id !== msgId));
    
    const { error } = await supabase.from("group_messages").delete().eq("id", msgId);
    
    if (error) {
      toast.error("Could not delete message: " + error.message);
      // If it failed, reload to show it again
      if (selectedGroup) loadMessages(selectedGroup.id);
    } else {
      toast.success("Message deleted");
      // Double check it's gone from DB
      if (selectedGroup) loadMessages(selectedGroup.id);
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const renderHeaderActions = () => (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon" onClick={() => setIsProfileOpen(true)} title="Profile Settings">
        <Settings className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
      </Button>
      <Popover onOpenChange={(open) => { if (open) markNotificationsRead(); }}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="relative" title="Notifications">
            <Bell className="w-5 h-5 text-muted-foreground hover:text-foreground transition-colors" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80 p-0" align="end">
          <div className="p-4 border-b font-medium">Notifications</div>
          <div className="max-h-64 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-4 text-sm text-muted-foreground text-center">No notifications</div>
            ) : (
              notifications.map(n => (
                <div key={n.id} className={`p-4 border-b text-sm ${!n.read ? 'bg-primary/5' : ''}`}>
                  <div className="font-medium">{n.content}</div>
                  <div className="text-xs text-muted-foreground mt-1">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</div>
                </div>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );

  const getDisplayName = (profile: Profile) => {
    return profile.display_name || profile.anonymous_name || "Anonymous";
  };

  if (!selectedGroup) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <div className="flex-1 pt-24 pb-8 px-4 max-w-4xl mx-auto w-full space-y-6">
          <div className="flex items-center justify-between mb-8">
            <h1 className="font-display text-3xl font-semibold text-foreground flex items-center gap-2">
              <Heart className="w-6 h-6 text-primary" /> Support Groups
            </h1>
            {renderHeaderActions()}
          </div>
          <p className="text-muted-foreground max-w-xl text-center mx-auto mb-8">
            Safe, moderated spaces to connect with others. New accounts start in Limited Trust mode to prevent spam and ensure a safe environment for everyone.
          </p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {groups.map(group => (
              <Card 
                key={group.id} 
                className="hover:border-primary/50 transition-colors cursor-pointer shadow-sm"
                onClick={() => setSelectedGroup(group)}
              >
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-primary" />
                    {group.topic}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground line-clamp-2">{group.rules}</p>
                  <div className="mt-4 flex items-center justify-between">
                    <Badge variant="secondary">Active Now</Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Profile Settings Dialog */}
        <Dialog open={isProfileOpen} onOpenChange={setIsProfileOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Chat Profile Settings</DialogTitle>
              <DialogDescription>
                Customize how you appear to others in support groups.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Display Name</Label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="e.g. Quiet Panda" />
              </div>
              <div className="space-y-2">
                <Label>Profile Picture</Label>
                <div className="flex items-center gap-4">
                  <Avatar className="w-16 h-16 border-2 border-primary/20">
                    <AvatarImage src={editAvatarUrl} />
                    <AvatarFallback>{editName.charAt(0).toUpperCase() || "?"}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 space-y-2">
                    <Input value={editAvatarUrl} onChange={(e) => setEditAvatarUrl(e.target.value)} placeholder="Paste an image URL..." />
                    <Button variant="outline" size="sm" onClick={generateRandomAvatar} className="w-full flex items-center gap-2">
                      <RefreshCw className="w-3 h-3" /> Generate Random Avatar
                    </Button>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsProfileOpen(false)}>Cancel</Button>
              <Button onClick={updateProfile}>Save Changes</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  const topLevelMessages = messages.filter(m => !m.parent_id);
  const getReplies = (parentId: string) => messages.filter(m => m.parent_id === parentId);

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <Navbar />
      <div className="flex-1 pt-16 flex flex-col max-w-4xl mx-auto w-full">
        <div className="bg-card border-b p-4 flex items-center justify-between z-10 shadow-sm">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setSelectedGroup(null)}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h2 className="font-semibold">{selectedGroup.topic}</h2>
              <p className="text-xs text-muted-foreground hidden sm:block">{selectedGroup.rules}</p>
            </div>
          </div>
          {renderHeaderActions()}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {topLevelMessages.length === 0 && (
            <div className="text-center text-muted-foreground mt-10 text-sm">
              No messages yet. Be the first to share in this group!
            </div>
          )}
          
          {topLevelMessages.map((msg) => {
            const isMe = msg.user_id === userId;
            const replies = getReplies(msg.id);
            const authorName = getDisplayName(msg.profiles);
            
            return (
              <div key={msg.id} className="space-y-1.5">
                <div className={`p-2.5 rounded-lg flex gap-2.5 ${isMe ? 'bg-primary/5 border border-primary/10' : 'bg-card border shadow-sm'}`}>
                  <Avatar className="w-7 h-7 mt-0.5 border">
                    <AvatarImage src={msg.profiles?.avatar_url || ""} />
                    <AvatarFallback className="text-xs">{authorName.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <div className="font-semibold text-[13px] text-foreground truncate mr-2 flex items-center gap-2">
                        {authorName}
                        {isMe && <span className="text-[9px] font-normal text-muted-foreground border px-1 rounded bg-background">You</span>}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 transition-opacity">
                        <span className="text-[10px] text-muted-foreground">
                          {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                        </span>
                        <button 
                          className="text-muted-foreground hover:text-primary flex items-center transition-colors" 
                          onClick={() => setReplyingTo(msg)}
                          title="Reply"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                        {!isMe ? (
                          <button 
                            onClick={() => { setReportingMessageId(msg.id); setIsReportOpen(true); }}
                            className="text-red-400 hover:text-red-600 transition-colors"
                            title="Report this message"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button 
                            onClick={() => deleteMessage(msg.id)}
                            className="text-muted-foreground hover:text-destructive transition-colors"
                            title="Delete message"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[13px] whitespace-pre-wrap text-foreground/90 leading-relaxed">{msg.content}</p>
                  </div>
                </div>

                {replies.length > 0 && (
                  <div className="ml-8 space-y-1.5 pl-3 border-l-2 border-border/50">
                    {replies.map(reply => {
                      const isReplyMe = reply.user_id === userId;
                      const replyAuthorName = getDisplayName(reply.profiles);
                      return (
                        <div key={reply.id} className={`p-2 rounded-md flex gap-2 ${isReplyMe ? 'bg-primary/5' : 'bg-muted/30'}`}>
                          <Avatar className="w-5 h-5 mt-0.5 border">
                            <AvatarImage src={reply.profiles?.avatar_url || ""} />
                            <AvatarFallback className="text-[9px]">{replyAuthorName.charAt(0).toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-baseline mb-0.5">
                              <div className="font-medium text-xs text-foreground truncate mr-2 flex items-center gap-2">
                                {replyAuthorName}
                                {isReplyMe && <span className="text-[8px] font-normal text-muted-foreground border px-1 rounded bg-background">You</span>}
                              </div>
                              <div className="flex items-center gap-2 shrink-0 transition-opacity">
                                <span className="text-[9px] text-muted-foreground">
                                  {formatDistanceToNow(new Date(reply.created_at), { addSuffix: true })}
                                </span>
                                {!isReplyMe ? (
                                  <button 
                                    onClick={() => { setReportingMessageId(reply.id); setIsReportOpen(true); }}
                                    className="text-red-400 hover:text-red-600 transition-colors"
                                    title="Report this reply"
                                  >
                                    <Flag className="w-3 h-3" />
                                  </button>
                                ) : (
                                  <button 
                                    onClick={() => deleteMessage(reply.id)}
                                    className="text-muted-foreground hover:text-destructive transition-colors"
                                    title="Delete reply"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-foreground/80 leading-snug">{reply.content}</p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        <div className="p-4 bg-background border-t shadow-sm">
          {userProfile?.trust_score !== undefined && userProfile.trust_score < 0 ? (
             <div className="bg-amber-50 text-amber-800 p-3 rounded-lg text-sm flex items-center gap-2 border border-amber-200">
               <ShieldAlert className="w-4 h-4" />
               Your account is in Limited Trust mode. You can read messages but cannot send them yet.
             </div>
          ) : (
            <div className="flex flex-col gap-2">
              {replyingTo && (
                <div className="flex items-center justify-between bg-muted/50 p-2 rounded-lg border text-sm">
                  <span className="text-muted-foreground truncate flex-1 flex items-center gap-1">
                    Replying to <span className="font-medium text-foreground">{getDisplayName(replyingTo.profiles)}</span>: <span className="italic truncate block max-w-[200px]">"{replyingTo.content}"</span>
                  </span>
                  <Button variant="ghost" size="icon" className="h-6 w-6 ml-2 shrink-0" onClick={() => setReplyingTo(null)}>
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              )}
              <div className="flex gap-2 items-end">
                <Textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder={replyingTo ? "Type your reply..." : "Share a message with the group..."}
                  className="min-h-[50px] resize-none focus-visible:ring-1"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                />
                <Button onClick={sendMessage} disabled={!newMessage.trim()} className="h-[50px] px-6">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog open={isReportOpen} onOpenChange={setIsReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report Message</DialogTitle>
            <DialogDescription>
              Help us keep this community safe. Why are you reporting this message?
            </DialogDescription>
          </DialogHeader>
          <RadioGroup value={reportReason} onValueChange={setReportReason} className="py-4">
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="harassment" id="r1" />
              <Label htmlFor="r1">Harassment or bullying</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="spam" id="r2" />
              <Label htmlFor="r2">Spam or self-promotion</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="self-harm" id="r3" />
              <Label htmlFor="r3">Self-harm concern</Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="inappropriate" id="r4" />
              <Label htmlFor="r4">Inappropriate content</Label>
            </div>
          </RadioGroup>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsReportOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={reportMessage}>Submit Report</Button>
          </div>
        </DialogContent>
      </Dialog>
      
      {/* Settings Profile Dialog (duplicated so it works inside Chat UI too) */}
      <Dialog open={isProfileOpen} onOpenChange={setIsProfileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chat Profile Settings</DialogTitle>
            <DialogDescription>
              Customize how you appear to others in support groups.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Display Name</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="e.g. Quiet Panda" />
            </div>
            <div className="space-y-2">
              <Label>Profile Picture</Label>
              <div className="flex items-center gap-4">
                <Avatar className="w-16 h-16 border-2 border-primary/20">
                  <AvatarImage src={editAvatarUrl} />
                  <AvatarFallback>{editName.charAt(0).toUpperCase() || "?"}</AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-2">
                  <Input value={editAvatarUrl} onChange={(e) => setEditAvatarUrl(e.target.value)} placeholder="Paste an image URL..." />
                  <Button variant="outline" size="sm" onClick={generateRandomAvatar} className="w-full flex items-center gap-2">
                    <RefreshCw className="w-3 h-3" /> Generate Random Avatar
                  </Button>
                </div>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIsProfileOpen(false)}>Cancel</Button>
            <Button onClick={updateProfile}>Save Changes</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SupportGroups;
