# Ops Pack MCP Server (MIT, Zero Dependencies)

An open-source MIT Model Context Protocol (MCP) stdio server for Node.js 18+ that lets Claude Desktop, Cursor, Windsurf, VS Code, and Cline browse the Top 15 high-AOV Operations Packs, export ready-to-import n8n and Make.com starter templates, and run offline deterministic CSV/JSON snapshot audits with zero API keys.

Last updated: 2026-12-24 | Version: 1.1.0 | License: MIT | Templates Repo: [benthepythondev00/ops-pack-n8n-make-templates](https://github.com/benthepythondev00/ops-pack-n8n-make-templates)

## Quick install (zero API keys)

Add to your MCP client config (`claude_desktop_config.json`, `.cursor/mcp.json`, or `mcp.json`):

```json
{
  "mcpServers": {
    "ops-pack-mcp": {
      "command": "npx",
      "args": ["-y", "github:benthepythondev00/ops-pack-mcp"]
    }
  }
}
```

Ready-to-paste client configs are in `configs/` (`claude-desktop.json`, `cursor.json`, `windsurf.json`, `vscode.json`, `cline.json`).

## Available MCP tools

| Tool | Purpose | Auth Required |
|---|---|---|
| `list_ops_packs` | Filter all 15 Ops Packs by category, max USD price, or keyword | None |
| `get_ops_pack` | Retrieve full pack metadata, buyer guide, Gumroad URL, and n8n/Make links | None |
| `recommend_ops_pack` | Match a plain-English operations problem to the best-fit Ops Pack(s) | None |
| `audit_csv_snapshot` | Run deterministic local triage across all 10 Top Ops Pack engines (`sec_form_d`, `construction_bid`, `b2b_enrichment`, `yahoo_finance`, `price_map`, `eu_uk_procurement`, `district_rental_yield`, `listingrail_b2b2b`, `saas_churn_renewal`, `saas_seat_utilization`) | None |
| `get_workflow_template` | Export ready-to-import n8n JSON or Make.com blueprint JSON for any Top 10 starter | None |

## Supported Ops Packs (Top 15)

| # | Ops Pack & Buyer Guide | Category | Price (USD) | Direct Checkout |
|---|---|---|---|---|
| 1 | [SEC Form D Outbound Deal-Flow Kit](https://benthepythondev00.github.io/packs/best-sec-form-d-outbound-deal-flow-spreadsheet-template/) | `finance` | $149 | [Gumroad](https://benthepythondev.gumroad.com/l/nzumh) |
| 2 | [Construction Takeoff & Bid Tracking Ops Pack](https://benthepythondev00.github.io/packs/construction-takeoff-bid-tracking/) | `construction` | $139 | [Gumroad](https://benthepythondev.gumroad.com/l/noheb) |
| 3 | [B2B Data Ops & Enrichment Automation Pack](https://benthepythondev00.github.io/packs/b2b-data-ops-enrichment/) | `b2b` | $129 | [Gumroad](https://benthepythondev.gumroad.com/l/rdpjif) |
| 4 | [Yahoo Finance Ops Pack](https://benthepythondev00.github.io/packs/yahoo-finance-ops-pack/) | `finance` | $129 | [Gumroad](https://benthepythondev.gumroad.com/l/fdgec) |
| 5 | [Competitor Price, Stock-Out & MAP & API Ops Pack](https://benthepythondev00.github.io/packs/best-competitor-price-stock-out-map-api-ops-n8n-workflow-template/) | `ecommerce` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/yxynnh) |
| 6 | [EU & UK Public Procurement Tender Alerts Ops Pack](https://benthepythondev00.github.io/packs/best-eu-uk-public-procurement-tender-alerts-ops-n8n-workflow-template/) | `procurement` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/uxzeiu) |
| 7 | [EU & US District Rental Yield Ops Pack](https://benthepythondev00.github.io/packs/best-eu-us-district-rental-yield-ops-n8n-workflow-template/) | `real-estate` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/qhehni) |
| 8 | [Listingrail B2B2B Ops Pack](https://benthepythondev00.github.io/packs/best-listingrail-b2b2b-ops-n8n-workflow-template/) | `real-estate` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/pkgnox) |
| 9 | [SaaS Churn & Renewal Ops Pack](https://benthepythondev00.github.io/packs/best-saas-churn-renewal-ops-n8n-workflow-template/) | `saas` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/pclgsc) |
| 10 | [SaaS Seat Utilization & Renewal Risk Ops Pack](https://benthepythondev00.github.io/packs/best-saas-seat-utilization-renewal-risk-ops-n8n-workflow-templat/) | `saas` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/xuvrkj) |
| 11 | [US Municipal Building Permit Ops Pack](https://benthepythondev00.github.io/packs/best-us-municipal-building-permit-ops-n8n-workflow-template/) | `permits` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/ylhotf) |
| 12 | [US Municipal Building Permits & pSEO Directory Ops Pack](https://benthepythondev00.github.io/packs/best-us-municipal-building-permits-pseo-directory-ops-pack/) | `permits` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/gqese) |
| 13 | [US Municipal Building Permit & Enriched Ops Pack](https://benthepythondev00.github.io/packs/us-municipal-building-permit-enriched-ops-pack/) | `permits` | $119 | [Gumroad](https://benthepythondev.gumroad.com/l/otfdxn) |
| 14 | [Arbeitsagentur Jobs Ops Pack](https://benthepythondev00.github.io/packs/best-arbeitsagentur-jobs-ops-n8n-workflow-template/) | `jobs` | $99 | [Gumroad](https://benthepythondev.gumroad.com/l/zepsx) |
| 15 | [B2B Decision-Maker ICP Scoring Ops Pack](https://benthepythondev00.github.io/packs/best-b2b-decision-maker-icp-scoring-ops-n8n-workflow-template/) | `b2b` | $99 | [Gumroad](https://benthepythondev.gumroad.com/l/czgmx) |

## Run tests locally

```bash
node --test tests/test_server.mjs
```
