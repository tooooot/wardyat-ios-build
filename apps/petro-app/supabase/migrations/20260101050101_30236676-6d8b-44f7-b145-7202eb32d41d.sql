-- Add max_players column to football_gatherings
ALTER TABLE football_gatherings ADD COLUMN IF NOT EXISTS max_players integer NOT NULL DEFAULT 20;

-- Add is_full column to football_gatherings  
ALTER TABLE football_gatherings ADD COLUMN IF NOT EXISTS is_full boolean NOT NULL DEFAULT false;

-- Enable Realtime on football_registrations (if not already)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND tablename = 'football_registrations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE football_registrations;
  END IF;
END $$;