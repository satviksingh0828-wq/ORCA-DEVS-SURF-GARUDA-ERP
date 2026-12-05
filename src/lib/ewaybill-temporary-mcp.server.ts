import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { temporaryBranches, prepareTemporaryEwayBill, generateApprovedTemporaryEwayBill } from "@/lib/ewaybill-temporary.server";
const schema = z.object({ branch_id:z.string().uuid(), payload:z.record(z.string(),z.unknown()) });
const read = { readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false };
function result(value: unknown) { return {content:[{type:"text" as const,text:JSON.stringify(value)}]}; }
function fail(error: unknown) { return {isError:true,content:[{type:"text" as const,text:error instanceof Error ? error.message : "Temporary E-Way Bill operation failed"}]}; }
export function registerTemporaryEwayBillTools(server: McpServer, actorId: string) {
  server.registerTool("temporary_eway_bill_branches", {
    title:"Temporary E-Way Bill branches",description:"Read branch ID, name, GSTIN, PIN and state. No provider call.",
    inputSchema:z.object({}),annotations:read,
  },async () => { try { return result(await temporaryBranches()); } catch(e) { return fail(e); } });
  server.registerTool("temporary_eway_bill_prepare", {
    title:"Prepare temporary E-Way Bill",description:"Validate complete invoice JSON without calling the provider. Never invent invoice, GST, PIN, distance, tax or goods data. Return exact payload for admin review in ERP Temporary E-Way Bill panel.",
    inputSchema:schema,annotations:read,
  },async input => { try { return result({...await prepareTemporaryEwayBill(input.branch_id,input.payload),generated:false,approval_required:true}); } catch(e) { return fail(e); } });
  server.registerTool("temporary_eway_bill_generate", {
    title:"Generate approved temporary E-Way Bill",description:"May issue a real E-Way Bill through the configured provider, without saving an ERP shipment. Requires explicit user instruction and one-time code issued by an ERP administrator for this exact branch and payload. Never retry automatically or use fictional data outside a confirmed sandbox.",
    inputSchema:schema.extend({approval_code:z.string().regex(/^orca_ewb_[A-Za-z0-9_-]{43}$/)}),
    annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:false,openWorldHint:true},
  },async input => { try { return result({response:(await generateApprovedTemporaryEwayBill(actorId,input.branch_id,input.payload,input.approval_code)).response,erp_shipment_created:false}); } catch(e) { return fail(e); } });
}
