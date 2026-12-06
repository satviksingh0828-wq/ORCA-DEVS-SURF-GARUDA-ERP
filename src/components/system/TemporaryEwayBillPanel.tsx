import { useMemo, useState } from "react";
import { Copy, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useBranches } from "@/lib/use-branches";
import { useSession } from "@/lib/session";
import { serverGenerateTemporaryEwayBill, serverApproveTemporaryEwayBillForMcp } from "@/lib/ewaybill-temporary";
import { normalizeTemporaryPayload, normalizeTemporaryApprovalInput } from "@/lib/ewaybill-temporary-payload";

const SAMPLE_PAYLOAD = {
  supplyType: "O",
  subSupplyType: "1",
  subSupplyDesc: "",
  docType: "INV",
  docNo: "PJAI260725",
  docDate: "07/09/2026",
  fromGstin: "08AHFPJ5504J1ZD",
  fromTrdName: "Atul Limited - ADH Jaipur depot",
  fromAddr1: "Road No 14, VKIA",
  fromAddr2: "",
  fromPlace: "Jaipur",
  fromPincode: 302013,
  actFromStateCode: 8,
  fromStateCode: 8,
  toGstin: "08AHFPJ5504J1ZD",
  toTrdName: "SHREE JI CHEM, UDAIPUR",
  toAddr1: "3 D.M. MARKET, INSIDE DELHI GATE",
  toAddr2: "SUTHARWADA ROAD",
  toPlace: "Udaipur",
  toPincode: 313001,
  actToStateCode: 8,
  toStateCode: 8,
  transactionType: 1,
  shipToGSTIN: "08AHFPJ5504J1ZD",
  shipToTradeName: "SHREE JI CHEM, UDAIPUR",
  otherValue: 0,
  totalValue: 30600,
  cgstValue: 2754,
  sgstValue: 2754,
  igstValue: 0,
  cessValue: 0,
  cessNonAdvolValue: 0,
  totInvValue: 36108,
  transporterId: "",
  transporterName: "KAMAL FREIGHT CARRIER",
  transDocNo: "",
  transMode: "1",
  transDistance: "0",
  transDocDate: "",
  vehicleNo: "RJ14AB1234",
  vehicleType: "R",
  itemList: [
    {
      productName: "POLYGRIP S 709 :: 4 X 5 LTRS (ROUND)",
      productDesc: "POLYGRIP S 709 :: 4 X 5 LTRS (ROUND)",
      hsnCode: 35069190,
      quantity: 120,
      qtyUnit: "LTR",
      cgstRate: 9,
      sgstRate: 9,
      igstRate: 0,
      cessRate: 0,
      cessNonadvol: 0,
      taxableAmount: 30600,
    },
  ],
};

export function TemporaryEwayBillPanel() {
  const { user } = useSession();
  const branches = useBranches();
  const [branchId, setBranchId] = useState("");
  const [json, setJson] = useState(() => JSON.stringify(SAMPLE_PAYLOAD, null, 2));
  const [response, setResponse] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approval,setApproval] = useState<{code:string;expiresAt:string} | null>(null);
  const selectedBranch = useMemo(
    () => branches.find((branch) => branch.id === branchId),
    [branches, branchId],
  );

  const isBatch = useMemo(() => {
    try { return Array.isArray(JSON.parse(json)); } catch { return false; }
  }, [json]);

  async function generate() {
    if (!user?.sessionToken) return toast.error("Your session has expired. Please sign in again.");
    if (!branchId) return toast.error("Select a branch first");
    let payload: Record<string, unknown>;
    try { payload = normalizeTemporaryPayload(JSON.parse(json), selectedBranch?.gstin); }
    catch(error) { return toast.error(error instanceof Error ? error.message : "Invalid JSON"); }
    const docNo = typeof payload.docNo === "string" ? payload.docNo : "without a document number";
    if (
      !window.confirm(
        `Generate a temporary E-Way Bill for ${selectedBranch?.branch_name ?? "this branch"} (${docNo})? This calls the E-Way Bill API and does not save an ORCA shipment.`,
      )
    )
      return;
    setLoading(true);
    setResponse(null);
    try {
      const result = await serverGenerateTemporaryEwayBill({
        data: { token: user.sessionToken, branchId, payload },
      });
      setResponse(result.response);
      toast.success("Temporary E-Way Bill API request completed");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not generate temporary E-Way Bill",
      );
    } finally {
      setLoading(false);
    }
  }

  async function approveForAi() {
    if (!user?.sessionToken || user.role !== "admin" || !branchId) return;
    let payload: Record<string, unknown> | Record<string, unknown>[];
    try { payload = normalizeTemporaryApprovalInput(JSON.parse(json), selectedBranch?.gstin); }
    catch(error) { return toast.error(error instanceof Error ? error.message : "Invalid JSON"); }
    const documents = Array.isArray(payload) ? payload : [payload];
    if (!window.confirm("Authorize AI to submit these " + documents.length + " exact document(s): " +
      documents.map(document => String(document.docNo)).join(", ") +
      " for " + (selectedBranch?.branch_name ?? "this branch") +
      "? The configured provider may issue a real E-Way Bill. Verify all invoice and transport details first.")) return;
    setApproving(true);
    setApproval(null);
    try {
      const result = await serverApproveTemporaryEwayBillForMcp({data:{token:user.sessionToken,branchId,payload}});
      setJson(JSON.stringify(result.payload,null,2));
      setApproval({code:result.code,expiresAt:result.expiresAt});
      toast.success("AI approval created for " + documents.length + " document(s)");
    } catch(error) { toast.error(error instanceof Error ? error.message : "Could not authorize AI"); }
    finally { setApproving(false); }
  }

  async function copyResponse() {
    if (response == null) return;
    await navigator.clipboard.writeText(JSON.stringify(response, null, 2));
    toast.success("Response copied");
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
        Temporary tool only: the JSON is sent to the configured E-Way Bill API and the response is
        shown here. It does not create an ORCA shipment or save the returned E-Way Bill.
      </div>
      <div className="surface-card space-y-5 p-5">
        <div className="space-y-2">
          <Label>Branch *</Label>
          <Select value={branchId} disabled={loading || approving} onValueChange={(value) => {setBranchId(value);setApproval(null);}}>
            <SelectTrigger>
              <SelectValue placeholder="Select branch" />
            </SelectTrigger>
            <SelectContent>
              {branches.map((branch) => (
                <SelectItem key={branch.id} value={branch.id}>
                  {branch.branch_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label>Generation JSON *</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loading || approving}
              onClick={() => {setJson(JSON.stringify(SAMPLE_PAYLOAD, null, 2));setApproval(null);}}
            >
              Load sample
            </Button>
          </div>
          <Textarea
            value={json}
            disabled={loading || approving}
            onChange={(event) => {setJson(event.target.value);setApproval(null);}}
            className="min-h-[520px] font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <Button type="button" onClick={() => void generate()} disabled={loading || approving || !!approval || !branchId || isBatch}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Generate temporary E-Way Bill
        </Button>
        {user?.role === "admin" && (
          <div className="space-y-3 rounded-lg border p-4">
            <h3 className="font-semibold">AI / MCP generation</h3>
            <p className="text-sm text-muted-foreground">Ask AI to prepare one JSON object or an array of up to 25 documents. Paste and review all documents, then approve once. One code authorizes only the reviewed documents in the selected branch, each at most once, for ten minutes. Do not also submit manually.</p>
            <Button type="button" variant="outline" onClick={() => void approveForAi()} disabled={loading || approving || !!approval || !branchId}>
              {approving && <Loader2 className="size-4 animate-spin" />} {isBatch ? "Approve batch for AI generation" : "Approve for AI generation"}
            </Button>
            {approval && <div className="space-y-2 rounded bg-muted/50 p-3">
              <p className="text-xs">Expires {new Date(approval.expiresAt).toLocaleTimeString()}</p>
              <pre className="overflow-auto text-xs">{approval.code}</pre>
              <Button type="button" variant="outline" size="sm" onClick={async () => {
                await navigator.clipboard.writeText(approval.code); toast.success("Approval copied");
              }}><Copy className="size-4" /> Copy AI approval</Button>
              <p className="text-xs text-muted-foreground">Share only with the intended AI. Changing the draft does not revoke an already issued approval.</p>
            </div>}
          </div>
        )}
      </div>
      {response !== null && (
        <div className="surface-card space-y-3 p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold">API Response</h3>
            <Button type="button" variant="outline" size="sm" onClick={() => void copyResponse()}>
              <Copy className="size-4" /> Copy
            </Button>
          </div>
          <pre className="max-h-[520px] overflow-auto rounded-lg bg-muted/50 p-4 text-xs leading-5">
            {JSON.stringify(response, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
