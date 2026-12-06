import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { normalizeTemporaryPayload, normalizeTemporaryApprovalInput, canonicalTemporaryPayload } from "@/lib/ewaybill-temporary-payload";

// Approval table is server-only and intentionally absent from generated DB types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabaseAdmin as any;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export async function requireTemporaryActor(actorId: string, adminOnly = true) {
  const { data, error } = await db.from("app_users").select("role,is_active,is_paused").eq("id", actorId).maybeSingle();
  if (error || !data || !data.is_active || data.is_paused ||
      (data.role !== "admin" && (adminOnly || data.role !== "semi_admin")))
    throw new Error("Active administrator access required");
}
export async function temporaryBranches() {
  const { data, error } = await db.from("branches").select("id,branch_name,gstin,pin_code,state_code").order("branch_name");
  if (error) throw new Error("Could not load branches");
  return data ?? [];
}
export async function prepareTemporaryEwayBill(branchId: string, input: unknown) {
  const { data, error } = await db.from("branches").select("id,branch_name,gstin").eq("id",branchId).maybeSingle();
  if (error || !data) throw new Error("Selected branch was not found");
  return { branch: { id: data.id, name: data.branch_name }, payload: normalizeTemporaryPayload(input, data.gstin) };
}
export async function prepareTemporaryApprovalInput(branchId: string, input: unknown) {
  const { data, error } = await db.from("branches").select("id,branch_name,gstin").eq("id",branchId).maybeSingle();
  if (error || !data) throw new Error("Selected branch was not found");
  return { branch: { id: data.id, name: data.branch_name }, payload: normalizeTemporaryApprovalInput(input, data.gstin) };
}
export async function requestTemporaryEwayBill(branchId: string, input: unknown) {
  const { payload } = await prepareTemporaryEwayBill(branchId,input);
    const baseUrl = process.env.EWB_RENDER_URL?.trim().replace(/\/$/, "");
    const apiKey = process.env.EWB_RENDER_API_KEY?.trim();
    if (!baseUrl || !apiKey) {
      throw new Error(
        "EWB_RENDER_URL and EWB_RENDER_API_KEY are not configured on the ORCA server",
      );
    }

    const path =
      process.env.EWB_GENERATE_PATH?.trim() || "/v1/branches/:branchId/ewaybills/generate";
    const endpoint = path.replace(":branchId", encodeURIComponent(branchId));
    const response = await fetch(
      `${baseUrl}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(60_000),
      },
    );
    const body = await response.json().catch(() => null);
    if (
      !response.ok || body === null ||
      (body && typeof body === "object" && (body as Record<string, unknown>).ok === false)
    ) {
      const error =
        body && typeof body === "object" ? (body as Record<string, unknown>).error : null;
      const message =
        error && typeof error === "object" ? (error as Record<string, unknown>).message : null;
      throw new Error(
        `${String(message ?? "Temporary E-Way Bill generation failed")} (HTTP ${response.status})`,
      );
    }
    return { response: body, endpoint };

}
export async function issueTemporaryApproval(actorId: string, branchId: string, input: unknown) {
  await requireTemporaryActor(actorId);
  const { payload } = await prepareTemporaryApprovalInput(branchId,input);
  const code = "orca_ewb_" + randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 600000).toISOString();
  const documents = Array.isArray(payload) ? payload : [payload];
  // One atomic insert. Each exact document has its own single-use claim;
  // the batch code never authorizes a document that was not reviewed.
  const approvals = documents.map(document => {
    const payloadHash = hash(canonicalTemporaryPayload(document));
    return {
      actor_id:actorId, branch_id:branchId,
      token_hash:Array.isArray(payload) ? hash(code + ":" + payloadHash) : hash(code),
      payload_hash:payloadHash, expires_at:expiresAt,
    };
  });
  const { error } = await db.from("temporary_eway_mcp_approvals").insert(approvals);
  if (error) throw new Error("Could not issue AI approval; check the database migration");
  return { code, expiresAt, payload };
}
export async function generateApprovedTemporaryEwayBill(actorId: string, branchId: string, input: unknown, code: string) {
  await requireTemporaryActor(actorId);
  const { payload } = await prepareTemporaryEwayBill(branchId,input);
  const now = new Date().toISOString();
  // Atomic single-use claim before calling the external provider.
  const { data, error } = await db.from("temporary_eway_mcp_approvals").update({ consumed_at:now })
    .eq("actor_id",actorId).eq("branch_id",branchId)
    .in("token_hash",[hash(code),hash(code + ":" + hash(canonicalTemporaryPayload(payload)))])
    .eq("payload_hash",hash(canonicalTemporaryPayload(payload)))
    .gt("expires_at",now).is("consumed_at",null).select("id").maybeSingle();
  if (error || !data) throw new Error("Approval invalid, expired, used, or does not match this exact payload and branch");
  try {
    return await requestTemporaryEwayBill(branchId,payload);
  } catch {
    throw new Error("Provider request failed or outcome is unknown. Approval for this document was consumed. Check provider status before authorizing another request.");
  }
}
