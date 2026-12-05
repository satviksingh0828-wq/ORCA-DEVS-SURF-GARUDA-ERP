# Temporary E-Way Bill MCP
Endpoint: /api/mcp/ltms-reports. Refresh tools after deployment. Existing OAuth or static MCP credentials work for preparing a draft. To submit:
1. Use temporary_eway_bill_branches and temporary_eway_bill_prepare with verified invoice JSON.
2. Paste the returned exact payload in Temporary E-Way Bill, select branch and review. Click Approve for AI generation.
3. Copy the single-use code and explicitly instruct AI to call temporary_eway_bill_generate with that code, branch and exact payload.
4. Check returned provider response. No ERP shipment is saved.
Codes are actor-, branch- and payload-bound and expire after ten minutes. They are consumed before calling the provider. Never retry automatically; verify upstream status if uncertain. The configured provider may be production; do not submit fictional data outside a confirmed sandbox. Apply the new SQL migration before deploying the approval workflow. Existing report credentials alone cannot authorize submission. The approval table stores hashes only.
