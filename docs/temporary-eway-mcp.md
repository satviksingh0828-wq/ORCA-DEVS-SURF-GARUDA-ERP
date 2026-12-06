# Temporary E-Way Bill MCP
Endpoint: /api/mcp/ltms-reports. Refresh tools after deployment. Existing OAuth or static MCP credentials work for preparing a draft.
1. Use temporary_eway_bill_branches and temporary_eway_bill_prepare with verified invoice JSON (one object or an array of up to 25 unique document numbers).
2. Paste the returned exact payload in Temporary E-Way Bill, select branch and review every document. Click Approve for AI generation or Approve batch for AI generation once.
3. Copy the code and explicitly instruct AI to call temporary_eway_bill_generate separately for each exact approved document using that same code and branch. The generate tool still takes a single object. Check each response; do not retry automatically and stop if the outcome is uncertain.
4. No ERP shipment is saved. Do not also submit manually.
Codes remain actor-, branch- and payload-bound and expire after ten minutes. Each document is independently consumed atomically before the provider call. A batch code cannot submit unreviewed or altered documents, or repeat a consumed document. The existing approval table stores only hashes and supports this without a new migration. The configured provider may be production; never submit fictional data outside a confirmed sandbox. Existing report credentials alone cannot authorize submission.
