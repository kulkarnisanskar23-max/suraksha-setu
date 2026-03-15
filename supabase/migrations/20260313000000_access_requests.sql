
-- Create access_requests table
CREATE TABLE public.access_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  share_link_id UUID NOT NULL REFERENCES public.share_links(id) ON DELETE CASCADE,
  requester_ip TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'approved', 'denied'
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can view access requests for their links" ON public.access_requests
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.share_links sl
      WHERE sl.id = share_link_id AND sl.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can update access requests for their links" ON public.access_requests
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.share_links sl
      WHERE sl.id = share_link_id AND sl.user_id = auth.uid()
    )
  );

CREATE POLICY "Anyone can insert access requests" ON public.access_requests
  FOR INSERT WITH CHECK (true);
