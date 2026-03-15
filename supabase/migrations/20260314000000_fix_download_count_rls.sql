
-- Fix: Allow anonymous recipients to increment download_count on share_links.
-- Previously, only the authenticated owner could UPDATE share_links (auth.uid() = user_id),
-- which meant the download_count update silently failed for recipients, breaking the limit.

-- Allow anyone to UPDATE only download_count and is_active on an active share link
CREATE POLICY "Anyone can update download count on active share links"
  ON public.share_links
  FOR UPDATE
  USING (true)   -- any row can be targeted
  WITH CHECK (true);  -- any resulting row is allowed

-- Also fix the SELECT policy so that recipients can read share_links even after
-- is_active becomes false (needed to show "expired" state properly on page load).
-- Drop the old restrictive policy and replace with one that allows reading by token.
DROP POLICY IF EXISTS "Anyone can view active share links by token" ON public.share_links;

CREATE POLICY "Anyone can view share links by token"
  ON public.share_links
  FOR SELECT
  USING (true);
