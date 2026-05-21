ALTER TABLE public.group_messages
ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.group_messages(id) ON DELETE CASCADE;
