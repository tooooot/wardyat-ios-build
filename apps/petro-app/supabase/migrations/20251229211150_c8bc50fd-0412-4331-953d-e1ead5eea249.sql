-- Create chat_messages table for public chat
CREATE TABLE public.chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_name TEXT DEFAULT 'مجهول',
  message TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read messages
CREATE POLICY "Anyone can read messages" 
ON public.chat_messages 
FOR SELECT 
USING (true);

-- Allow anyone to insert messages
CREATE POLICY "Anyone can insert messages" 
ON public.chat_messages 
FOR INSERT 
WITH CHECK (true);

-- Allow anyone to delete old messages
CREATE POLICY "Anyone can delete old messages" 
ON public.chat_messages 
FOR DELETE 
USING (created_at < now() - INTERVAL '2 days');

-- Enable realtime for messages table
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;