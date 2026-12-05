-- Single-use, payload-bound approval for temporary E-Way Bill MCP.
CREATE TABLE IF NOT EXISTS public.temporary_eway_mcp_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  payload_hash text NOT NULL CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  CHECK (expires_at > created_at)
);
ALTER TABLE public.temporary_eway_mcp_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.temporary_eway_mcp_approvals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.temporary_eway_mcp_approvals TO service_role;
