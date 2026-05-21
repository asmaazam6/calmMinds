-- 1. Add avatar_url to profiles if not exists
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 2. Notifications Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(user_id) ON DELETE CASCADE NOT NULL,
  actor_id UUID REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.support_groups(id) ON DELETE CASCADE,
  message_id UUID REFERENCES public.group_messages(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  content TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id);

-- 3. Trigger for Notifications on Reply
CREATE OR REPLACE FUNCTION handle_new_reply()
RETURNS TRIGGER AS $$
DECLARE
  parent_user_id UUID;
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT user_id INTO parent_user_id FROM public.group_messages WHERE id = NEW.parent_id;
    
    IF parent_user_id != NEW.user_id THEN
      INSERT INTO public.notifications (user_id, actor_id, group_id, message_id, type, content)
      VALUES (parent_user_id, NEW.user_id, NEW.group_id, NEW.id, 'reply', 'Someone replied to your message');
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_message_reply ON public.group_messages;
CREATE TRIGGER on_message_reply
  AFTER INSERT ON public.group_messages
  FOR EACH ROW EXECUTE FUNCTION handle_new_reply();

-- 4. Enable Realtime for group_messages
-- This fixes the issue where you have to reload to see messages!
ALTER PUBLICATION supabase_realtime ADD TABLE public.group_messages;
