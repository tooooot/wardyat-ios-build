-- Create push_subscriptions table for storing device push tokens
CREATE TABLE public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  subscription_type TEXT NOT NULL CHECK (subscription_type IN ('fcm', 'web_push')),
  token TEXT, -- FCM token for native apps
  endpoint TEXT, -- Web Push endpoint URL
  p256dh TEXT, -- Web Push p256dh key
  auth TEXT, -- Web Push auth key
  shift_group TEXT,
  player_name TEXT DEFAULT 'لاعب',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(device_id, subscription_type)
);

-- Enable RLS
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Anyone can read push subscriptions"
ON public.push_subscriptions
FOR SELECT
USING (true);

CREATE POLICY "Anyone can insert push subscriptions"
ON public.push_subscriptions
FOR INSERT
WITH CHECK (true);

CREATE POLICY "Anyone can update their own subscriptions"
ON public.push_subscriptions
FOR UPDATE
USING (true);

CREATE POLICY "Anyone can delete their own subscriptions"
ON public.push_subscriptions
FOR DELETE
USING (true);

-- Enable realtime for push_subscriptions
ALTER PUBLICATION supabase_realtime ADD TABLE public.push_subscriptions;