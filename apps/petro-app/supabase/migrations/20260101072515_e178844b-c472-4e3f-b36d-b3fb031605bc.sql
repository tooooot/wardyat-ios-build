-- Drop the old check constraint that only allows morning/afternoon/night
ALTER TABLE public.football_gatherings DROP CONSTRAINT IF EXISTS football_gatherings_shift_type_check;