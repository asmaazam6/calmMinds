
-- Create category enum
CREATE TYPE public.post_category AS ENUM ('anxiety', 'sadness', 'stress', 'sleep', 'general');

-- Support posts table
CREATE TABLE public.support_posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'Anonymous',
  content TEXT NOT NULL,
  category post_category NOT NULL DEFAULT 'general',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.support_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone signed in can view posts" ON public.support_posts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can create posts" ON public.support_posts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own posts" ON public.support_posts FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Support replies table
CREATE TABLE public.support_replies (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id UUID NOT NULL REFERENCES public.support_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'Anonymous',
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.support_replies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone signed in can view replies" ON public.support_replies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can create replies" ON public.support_replies FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own replies" ON public.support_replies FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Index for faster queries
CREATE INDEX idx_support_posts_category ON public.support_posts(category);
CREATE INDEX idx_support_replies_post_id ON public.support_replies(post_id);
