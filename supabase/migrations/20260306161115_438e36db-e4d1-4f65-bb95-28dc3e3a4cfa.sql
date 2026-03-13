
-- Fix download_logs INSERT policy - restrict to only allow inserting when share_link_id is valid
DROP POLICY IF EXISTS "Anyone can insert download logs" ON public.download_logs;

CREATE POLICY "Anyone can insert download logs for valid share links" ON public.download_logs
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.share_links sl
      WHERE sl.id = share_link_id AND sl.is_active = true
    )
  );
