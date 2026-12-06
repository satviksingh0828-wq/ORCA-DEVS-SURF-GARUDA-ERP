export type TemporaryPayload = Record<string, unknown>;
function object(value: unknown): value is TemporaryPayload {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function required(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(label + " is required");
  return value.trim();
}
function number(value: unknown, label: string, positive = false) {
  if ((typeof value !== "number" && typeof value !== "string") ||
      (typeof value === "string" && !value.trim()) ||
      !Number.isFinite(Number(value)) || Number(value) < 0 ||
      (positive && Number(value) === 0)) throw new Error("Invalid " + label);
}
export function normalizeTemporaryPayload(input: unknown, gstin?: string | null): TemporaryPayload {
  if (!object(input)) throw new Error("JSON must be an object");
  const p = { ...input };
  required(p.docNo, "docNo");
  const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(required(p.docDate, "docDate"));
  if (!date) throw new Error("docDate must use DD/MM/YYYY");
  const [, d, m, y] = date;
  const dt = new Date(Date.UTC(+y, +m - 1, +d));
  if (dt.getUTCDate() !== +d || dt.getUTCMonth() !== +m - 1 || dt.getUTCFullYear() !== +y)
    throw new Error("Invalid docDate");
  p.fromGstin = required(p.fromGstin, "fromGstin").toUpperCase();
  p.toGstin = required(p.toGstin, "toGstin").toUpperCase();
  if (gstin?.trim() && gstin.trim().toUpperCase() !== p.fromGstin)
    throw new Error("fromGstin does not match selected branch GSTIN");
  for (const key of ["fromPincode", "toPincode"])
    if (!/^[1-9]\d{5}$/.test(String(p[key] ?? ""))) throw new Error(key + " must be a six-digit PIN");
  if (!["1","2","3","4"].includes(String(p.transMode))) throw new Error("Invalid transMode");
  if (String(p.transMode) === "1") required(p.vehicleNo, "vehicleNo");
  number(p.transDistance, "transDistance");
  if (!Array.isArray(p.itemList) || !p.itemList.length || p.itemList.length > 250)
    throw new Error("itemList must contain 1 to 250 items");
  p.itemList = p.itemList.map((item: unknown) => {
    if (!object(item)) throw new Error("Invalid item");
    required(item.productName, "productName");
    if (!/^\d{4,8}$/.test(String(item.hsnCode ?? ""))) throw new Error("Invalid HSN code");
    number(item.quantity, "quantity", true);
    number(item.taxableAmount, "taxableAmount");
    const unit = required(item.qtyUnit, "qtyUnit").toUpperCase();
    return { ...item, qtyUnit: unit === "PKT" ? "PAC" : unit };
  });
  number(p.totalValue, "totalValue");
  number(p.totInvValue, "totInvValue");
  return p;
}
export function canonicalTemporaryPayload(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalTemporaryPayload).join(",") + "]";
  if (object(value)) return "{" + Object.keys(value).sort().map(key =>
    JSON.stringify(key) + ":" + canonicalTemporaryPayload(value[key])).join(",") + "}";
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error("Only JSON values are allowed");
  return json;
}

// Validate every document before an administrator approves the batch.
export function normalizeTemporaryApprovalInput(input: unknown, gstin?: string | null): TemporaryPayload | TemporaryPayload[] {
  if (!Array.isArray(input)) return normalizeTemporaryPayload(input, gstin);
  if (input.length < 1 || input.length > 25) throw new Error("Batch must contain 1 to 25 documents");
  const documents = input.map(value => normalizeTemporaryPayload(value, gstin));
  const seen = new Set<string>();
  for (const document of documents) {
    const key = String(document.docNo).trim().toUpperCase();
    if (seen.has(key)) throw new Error("Duplicate document number: " + key);
    seen.add(key);
  }
  return documents;
}
