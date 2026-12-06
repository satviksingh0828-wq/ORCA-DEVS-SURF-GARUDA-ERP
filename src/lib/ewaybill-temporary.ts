import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { verifyAppToken } from "@/lib/user-auth";
const schema = z.object({ token:z.string().min(1), branchId:z.string().uuid(), payload:z.record(z.string(),z.unknown()) });
export const serverGenerateTemporaryEwayBill = createServerFn({method:"POST"})
  .validator(schema).handler(async ({data}) => {
    const session = await verifyAppToken(data.token);
    if (!session) throw new Error("Unauthorized");
    const { requireTemporaryActor, requestTemporaryEwayBill } = await import("@/lib/ewaybill-temporary.server");
    await requireTemporaryActor(session.uid,false);
    return requestTemporaryEwayBill(data.branchId,data.payload);
  });
export const serverApproveTemporaryEwayBillForMcp = createServerFn({method:"POST"})
  .validator(schema.extend({payload:z.union([z.record(z.string(),z.unknown()),z.array(z.record(z.string(),z.unknown())).min(1).max(25)])})).handler(async ({data}) => {
    const session = await verifyAppToken(data.token);
    if (!session || session.role !== "admin") throw new Error("Administrator access required");
    const { issueTemporaryApproval } = await import("@/lib/ewaybill-temporary.server");
    return issueTemporaryApproval(session.uid,data.branchId,data.payload);
  });
