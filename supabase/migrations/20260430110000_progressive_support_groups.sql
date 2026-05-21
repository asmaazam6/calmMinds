-- 1. Modify Profiles Table for Progressive Trust
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS anonymous_name TEXT,
ADD COLUMN IF NOT EXISTS trust_score INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS reports_count INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'restricted', 'banned'));

-- Function to set a random anonymous name if not provided
CREATE OR REPLACE FUNCTION set_anonymous_name()
RETURNS TRIGGER AS $$
DECLARE
  adjectives TEXT[] := ARRAY['Quiet', 'Calm', 'Gentle', 'Brave', 'Kind', 'Hopeful', 'Serene', 'Strong'];
  nouns TEXT[] := ARRAY['Panda', 'Fox', 'Owl', 'Bear', 'Wolf', 'Deer', 'Cat', 'Bird'];
BEGIN
  IF NEW.anonymous_name IS NULL THEN
    NEW.anonymous_name := adjectives[1 + floor(random() * array_length(adjectives, 1))] || ' ' || 
                          nouns[1 + floor(random() * array_length(nouns, 1))] || ' ' || 
                          floor(random() * 9999)::text;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ensure_anonymous_name
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION set_anonymous_name();

-- 2. Support Groups Table
CREATE TABLE public.support_groups (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  topic TEXT NOT NULL,
  rules TEXT NOT NULL DEFAULT 'Be kind and supportive.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Group Members (Roles & Moderation)
CREATE TABLE public.group_members (
  group_id UUID REFERENCES public.support_groups(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator', 'admin')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

-- 4. Messages Table
CREATE TABLE public.group_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES public.support_groups(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(user_id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  flags_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden', 'deleted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Message Reports Table
CREATE TABLE public.message_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  message_id UUID REFERENCES public.group_messages(id) ON DELETE CASCADE NOT NULL,
  reporter_user_id UUID REFERENCES public.profiles(user_id) ON DELETE CASCADE NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, reporter_user_id) -- A user can only report a message once
);

-- 6. Moderation Triggers

-- Auto-Filter Trigger (Basic Keyword Blocking)
CREATE OR REPLACE FUNCTION filter_bad_words()
RETURNS TRIGGER AS $$
DECLARE
  bad_words TEXT[] := ARRAY['spam', 'harassment', 'abuse', 'hate']; -- Expand as needed
  word TEXT;
BEGIN
  FOREACH word IN ARRAY bad_words
  LOOP
    IF NEW.content ILIKE '%' || word || '%' THEN
      -- Automatically flag or hide the message
      NEW.status := 'hidden';
      NEW.flags_count := NEW.flags_count + 1;
      EXIT;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_auto_filter
  BEFORE INSERT ON public.group_messages
  FOR EACH ROW EXECUTE FUNCTION filter_bad_words();

-- Auto-Hide on 3 Reports Trigger
CREATE OR REPLACE FUNCTION handle_message_report()
RETURNS TRIGGER AS $$
DECLARE
  total_reports INTEGER;
  msg_user_id UUID;
BEGIN
  -- Count reports for this message
  SELECT COUNT(*) INTO total_reports FROM public.message_reports WHERE message_id = NEW.message_id;
  
  -- Update the message flags_count
  UPDATE public.group_messages SET flags_count = total_reports WHERE id = NEW.message_id;

  -- Auto-hide if 3 or more reports
  IF total_reports >= 3 THEN
    UPDATE public.group_messages SET status = 'hidden' WHERE id = NEW.message_id AND status != 'deleted';
    
    -- Increment the offender's profile reports_count
    SELECT user_id INTO msg_user_id FROM public.group_messages WHERE id = NEW.message_id;
    UPDATE public.profiles SET reports_count = reports_count + 1 WHERE user_id = msg_user_id;
    
    -- Optional: If reports_count gets too high, ban them
    -- UPDATE public.profiles SET account_status = 'banned' WHERE user_id = msg_user_id AND reports_count >= 10;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_message_reported
  AFTER INSERT ON public.message_reports
  FOR EACH ROW EXECUTE FUNCTION handle_message_report();

-- 7. Row Level Security (RLS)

ALTER TABLE public.support_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;

-- Groups are public to read
CREATE POLICY "Anyone can view groups" ON public.support_groups FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can create groups" ON public.support_groups FOR INSERT TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND account_status = 'active')
);

-- Members can view members, join if not banned
CREATE POLICY "Anyone can view members" ON public.group_members FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can join groups" ON public.group_members FOR INSERT TO authenticated WITH CHECK (
  auth.uid() = user_id AND 
  EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND account_status = 'active')
);

-- Messages: Can only view visible, or if you are the sender or moderator
CREATE POLICY "View messages" ON public.group_messages FOR SELECT TO authenticated USING (
  status = 'visible' OR 
  user_id = auth.uid() OR
  EXISTS (SELECT 1 FROM public.group_members WHERE group_id = group_messages.group_id AND user_id = auth.uid() AND role IN ('moderator', 'admin'))
);

-- Can only post if trust_score >= 0 and not banned (limited trust mode logic can be expanded here)
CREATE POLICY "Send messages" ON public.group_messages FOR INSERT TO authenticated WITH CHECK (
  auth.uid() = user_id AND 
  status = 'visible' AND
  EXISTS (SELECT 1 FROM public.profiles WHERE user_id = auth.uid() AND account_status = 'active' AND trust_score >= 0)
);

-- Moderators can delete/hide messages
CREATE POLICY "Update messages" ON public.group_messages FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM public.group_members WHERE group_id = group_messages.group_id AND user_id = auth.uid() AND role IN ('moderator', 'admin'))
);

-- Reporting
CREATE POLICY "View reports" ON public.message_reports FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.group_messages gm
    JOIN public.group_members mem ON mem.group_id = gm.group_id
    WHERE gm.id = message_reports.message_id AND mem.user_id = auth.uid() AND mem.role IN ('moderator', 'admin')
  )
);
CREATE POLICY "Create reports" ON public.message_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_user_id);

-- Insert initial default groups
INSERT INTO public.support_groups (topic, rules) VALUES 
('Anxiety Support', 'Be kind. Share coping mechanisms. No medical advice.'),
('Overcoming Depression', 'Support each other. Avoid triggering content.'),
('General Chat', 'A safe space to just talk about your day.'),
('Stress Management', 'Share how you handle stress at work or school.');
