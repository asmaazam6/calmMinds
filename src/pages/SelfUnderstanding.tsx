import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BarChart3, BookOpen, Brain, Heart, TrendingUp } from "lucide-react";
import Navbar from "@/components/Navbar";
import MoodTracker from "@/components/self-understanding/MoodTracker";
import Journaling from "@/components/self-understanding/Journaling";
import SelfQuizzes from "@/components/self-understanding/SelfQuizzes";
import WeeklyInsights from "@/components/self-understanding/WeeklyInsights";

const SelfUnderstanding = () => {
  const [userId, setUserId] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate("/login"); return; }
      setUserId(session.user.id);
    };
    init();
  }, [navigate]);

  if (!userId) return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 flex items-center justify-center">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <div className="flex-1 pt-20 pb-8 px-4 max-w-2xl mx-auto w-full space-y-6">
        <div className="text-center space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground flex items-center justify-center gap-2">
            <Heart className="w-5 h-5 text-primary" />
            Understand Yourself
          </h1>
          <p className="text-sm text-muted-foreground">
            Simple tools to help you notice patterns, explore your feelings, and grow 💚
          </p>
        </div>

        <Tabs defaultValue="mood" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="mood" className="flex items-center gap-1 text-xs sm:text-sm">
              <BarChart3 className="w-3.5 h-3.5" /> Mood
            </TabsTrigger>
            <TabsTrigger value="journal" className="flex items-center gap-1 text-xs sm:text-sm">
              <BookOpen className="w-3.5 h-3.5" /> Journal
            </TabsTrigger>
            <TabsTrigger value="quizzes" className="flex items-center gap-1 text-xs sm:text-sm">
              <Brain className="w-3.5 h-3.5" /> Quizzes
            </TabsTrigger>
            <TabsTrigger value="insights" className="flex items-center gap-1 text-xs sm:text-sm">
              <TrendingUp className="w-3.5 h-3.5" /> Weekly
            </TabsTrigger>
          </TabsList>

          <TabsContent value="mood" className="mt-4">
            <MoodTracker userId={userId} />
          </TabsContent>
          <TabsContent value="journal" className="mt-4">
            <Journaling userId={userId} />
          </TabsContent>
          <TabsContent value="quizzes" className="mt-4">
            <SelfQuizzes userId={userId} />
          </TabsContent>
          <TabsContent value="insights" className="mt-4">
            <WeeklyInsights userId={userId} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default SelfUnderstanding;
