import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Heart, LogOut, MessageCircle, Users, User as UserIcon, Brain, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

const Navbar = () => {
  const [user, setUser] = useState<User | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchProfile = async (userId: string) => {
      const { data } = await supabase.from("profiles").select("avatar_url").eq("user_id", userId).single();
      if (data) setAvatarUrl(data.avatar_url);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) fetchProfile(session.user.id);
      else setAvatarUrl(null);
    });
    
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) fetchProfile(session.user.id);
    });
    
    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md bg-background/80 border-b border-border/50">
      <div className="container mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <Heart className="w-5 h-5 text-primary transition-transform group-hover:scale-110" />
          <span className="font-display text-xl font-semibold text-foreground">CalmMinds</span>
        </Link>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <Button variant="calm-outline" size="sm" asChild>
                <Link to="/chat">
                  <MessageCircle className="w-4 h-4 mr-1" />
                  Talk to AI
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/support">
                  <Users className="w-4 h-4 mr-1" />
                  Support
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/self">
                  <Brain className="w-4 h-4 mr-1" />
                  Self Tools
                </Link>
              </Button>
              <Button variant="ghost" size="icon" asChild title="Your Memory">
                <Link to="/memory">
                  <Sparkles className="w-4 h-4" />
                </Link>
              </Button>
              <Button variant="ghost" size="icon" asChild title="Profile" className="rounded-full overflow-hidden">
                <Link to="/profile">
                  {avatarUrl ? (
                    <Avatar className="w-6 h-6">
                      <AvatarImage src={avatarUrl} />
                      <AvatarFallback><UserIcon className="w-4 h-4" /></AvatarFallback>
                    </Avatar>
                  ) : (
                    <UserIcon className="w-4 h-4" />
                  )}
                </Link>
              </Button>
              <Button variant="ghost" size="icon" onClick={handleLogout} title="Sign out">
                <LogOut className="w-4 h-4" />
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login">Sign in</Link>
              </Button>
              <Button variant="calm" size="sm" asChild>
                <Link to="/signup">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
