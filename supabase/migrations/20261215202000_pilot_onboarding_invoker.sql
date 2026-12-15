-- The atomic onboarding RPC uses ordinary owner-scoped RLS policies.
-- Keep it SECURITY INVOKER; only the nested invitation-token creator needs definer rights.
alter function public.benchmark_add_pilot_participant(uuid,text,text,text,text,text) security invoker;
