#!/usr/bin/env node
// Ops Pack MCP server: zero-dependency MIT stdio JSON-RPC 2.0 wrapper
// for discovering the Top 15 high-AOV Ops Packs, retrieving n8n/Make starter
// templates, and running offline deterministic CSV/JSON ops snapshot audits.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const VERSION = "1.1.0";
const NAME = "ops-pack-mcp";
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const HERE = path.dirname(fileURLToPath(import.meta.url));
const CATALOG = JSON.parse(fs.readFileSync(path.join(HERE, "data", "catalog.json"), "utf8"));
const TOOLS_DOC = JSON.parse(fs.readFileSync(path.join(HERE, "tools.json"), "utf8"));
const WORKFLOWS = JSON.parse(fs.readFileSync(path.join(HERE, "data", "workflows.json"), "utf8"));
const TIER1_RIVERS = JSON.parse(fs.readFileSync(path.join(HERE, "data", "tier1-rivers.json"), "utf8"));
const PACKS = CATALOG.packs;
const PUBLIC_TOOLS = TOOLS_DOC.tools;

const WORKFLOW_BY_ENGINE = {
  sec_form_d: "sec-form-d-deal-flow",
  construction_bid: "construction-bid-tracking",
  b2b_enrichment: "b2b-data-ops-enrichment",
  yahoo_finance: "yahoo-finance-ops",
  price_map: "competitor-price-map",
  eu_uk_procurement: "eu-uk-procurement-tenders",
  district_rental_yield: "eu-us-district-rental-yield",
  listingrail_b2b2b: "listingrail-b2b2b-feed-monitor",
  saas_churn_renewal: "saas-churn-renewal-ops",
  saas_seat_utilization: "saas-seat-utilization-risk",
};

function toolOk(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
    isError: false,
  };
}

function toolErr(message) {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: message }, null, 2) }],
    isError: true,
  };
}

function normalizeDomain(raw) {
  return String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
}

export function runAuditEngine(engine, rows) {
  const wfId = WORKFLOW_BY_ENGINE[engine];
  if (!wfId) {
    throw new Error(`Unsupported engine "${engine}". Choose one of: ${Object.keys(WORKFLOW_BY_ENGINE).join(", ")}.`);
  }
  const bundle = WORKFLOWS[wfId];
  const inputRows = Array.isArray(rows) && rows.length > 0 ? rows : bundle.sample_rows;
  const pack = PACKS.find((p) => p.starter_workflow === wfId);

  let results = [];
  let flagField = "alert_triggered";

  if (engine === "sec_form_d") {
    flagField = "qualified";
    const seen = new Set();
    for (const row of inputRows) {
      const cik = String(row.cik || "").trim().padStart(10, "0");
      const accession = String(row.accession_number || "").trim();
      const key = `${cik}:${accession}`;
      if (!accession || seen.has(key)) continue;
      seen.add(key);
      const amountUsd = Number(row.total_offering_amount_usd || 0);
      const soldUsd = Number(row.total_amount_sold_usd || 0);
      const isAmendment = Boolean(row.is_amendment);
      const flags = [];
      if (amountUsd >= 1000000) flags.push("meets_min_raise");
      flags.push(isAmendment ? "amendment_followup" : "new_offering");
      if (amountUsd > 0 && soldUsd / amountUsd >= 0.5) flags.push("half_filled");
      results.push({
        dedupe_key: key,
        company_name: String(row.company_name || "").trim(),
        cik,
        accession_number: accession,
        total_offering_amount_usd: amountUsd,
        total_amount_sold_usd: soldUsd,
        is_amendment: isAmendment,
        qualified: amountUsd >= 1000000,
        flags,
      });
    }
  } else if (engine === "construction_bid") {
    flagField = "needs_review";
    for (const row of inputRows) {
      const baseline = Number(row.baseline_estimate_usd || 0);
      const currentBid = Number(row.submitted_bid_usd || 0);
      const variancePct = baseline > 0 ? Number((((currentBid - baseline) / baseline) * 100).toFixed(2)) : 0;
      const status = String(row.bid_status || "submitted").toLowerCase().trim();
      const flags = [];
      if (Math.abs(variancePct) >= 5.0) flags.push(variancePct > 0 ? "cost_overrun" : "suspicious_underbid");
      if (status === "overdue" || status === "missing") flags.push("overdue_subcontractor");
      if (row.scope_confirmed === false) flags.push("scope_unconfirmed");
      results.push({
        project_id: String(row.project_id || "").trim(),
        csi_division: String(row.csi_division || "").trim(),
        subcontractor: String(row.subcontractor || "").trim(),
        variance_pct: variancePct,
        bid_status: status,
        needs_review: flags.length > 0,
        flags,
      });
    }
  } else if (engine === "b2b_enrichment") {
    flagField = "needs_enrichment";
    const required = ["company_name", "domain", "industry", "employee_count", "contact_email", "linkedin_url"];
    const seenDomains = new Set();
    for (const row of inputRows) {
      const domain = normalizeDomain(row.domain || row.website);
      const isDuplicate = Boolean(domain && seenDomains.has(domain));
      if (domain) seenDomains.add(domain);
      const missing = [];
      for (const field of required) {
        const val = field === "domain" ? domain : row[field];
        if (val === undefined || val === null || String(val).trim() === "" || Number(val) === 0) missing.push(field);
      }
      const completenessScore = Math.round(((required.length - missing.length) / required.length) * 100);
      results.push({
        company_name: String(row.company_name || "").trim(),
        normalized_domain: domain,
        is_duplicate: isDuplicate,
        completeness_score: completenessScore,
        missing_fields: missing,
        needs_enrichment: !isDuplicate && completenessScore < 75,
      });
    }
  } else if (engine === "yahoo_finance") {
    flagField = "alert_triggered";
    for (const row of inputRows) {
      const prevClose = Number(row.previous_close || 0);
      const price = Number(row.price || 0);
      const changePct = prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;
      const staleHours = Number(row.quote_age_hours || 0);
      const flags = [];
      if (Math.abs(changePct) >= 5.0) flags.push(changePct > 0 ? "large_gain" : "large_drawdown");
      if (staleHours > 48) flags.push("stale_feed");
      if (row.expected_currency && row.currency && row.expected_currency !== row.currency) flags.push("currency_mismatch");
      results.push({
        ticker: String(row.ticker || "").toUpperCase().trim(),
        price,
        previous_close: prevClose,
        change_pct: changePct,
        alert_triggered: flags.length > 0,
        flags,
      });
    }
  } else if (engine === "price_map") {
    flagField = "alert_triggered";
    for (const row of inputRows) {
      const mapPrice = Number(row.map_price_usd || 0);
      const prevPrice = Number(row.previous_price_usd || 0);
      const observed = Number(row.observed_price_usd || 0);
      const dropPct = prevPrice > 0 ? Number((((prevPrice - observed) / prevPrice) * 100).toFixed(2)) : 0;
      const prevStock = String(row.previous_stock || "").toLowerCase().trim();
      const currStock = String(row.current_stock || "").toLowerCase().trim();
      const flags = [];
      if (mapPrice > 0 && observed > 0 && observed < mapPrice) flags.push("map_violation");
      if (prevStock === "in_stock" && currStock === "out_of_stock") flags.push("stockout_transition");
      if (dropPct >= 8.0) flags.push("competitor_price_drop");
      results.push({
        sku: String(row.sku || "").trim(),
        competitor: String(row.competitor || "").trim(),
        map_price_usd: mapPrice,
        observed_price_usd: observed,
        price_drop_pct: dropPct,
        alert_triggered: flags.length > 0,
        flags,
      });
    }
  } else if (engine === "eu_uk_procurement") {
    flagField = "qualified";
    const seen = new Set();
    for (const row of inputRows) {
      const noticeId = String(row.notice_id || "").trim();
      if (!noticeId || seen.has(noticeId)) continue;
      seen.add(noticeId);
      const value = Number(row.estimated_value || 0);
      const daysLeft = Number(row.days_to_deadline ?? 999);
      const flags = [];
      if (value >= 100000) flags.push("meets_value_threshold");
      if (daysLeft >= 0 && daysLeft <= 14) flags.push("urgent_deadline");
      const qualified = value >= 100000 && daysLeft >= 0;
      results.push({
        notice_id: noticeId,
        portal: String(row.portal || "EU_TED").trim(),
        buyer: String(row.buyer || "").trim(),
        estimated_value: value,
        days_to_deadline: daysLeft,
        qualified,
        flags,
      });
    }
  } else if (engine === "district_rental_yield") {
    flagField = "alert_triggered";
    for (const row of inputRows) {
      const medianPrice = Number(row.median_purchase_price || 0);
      const monthlyRent = Number(row.median_monthly_rent || 0);
      const grossYieldPct = medianPrice > 0 ? Number((((monthlyRent * 12) / medianPrice) * 100).toFixed(2)) : 0;
      const rentGrowthPct = Number(row.yoy_rent_growth_pct || 0);
      const vacancyPct = Number(row.vacancy_rate_pct || 0);
      const flags = [];
      if (grossYieldPct >= 7.0) flags.push("high_gross_yield");
      if (rentGrowthPct >= 6.0) flags.push("strong_rent_growth");
      if (vacancyPct >= 8.0) flags.push("elevated_vacancy");
      results.push({
        country: String(row.country || "").toUpperCase(),
        city: String(row.city || "").trim(),
        district: String(row.district || "").trim(),
        gross_yield_pct: grossYieldPct,
        yoy_rent_growth_pct: rentGrowthPct,
        vacancy_rate_pct: vacancyPct,
        alert_triggered: flags.length > 0,
        flags,
      });
    }
  } else if (engine === "listingrail_b2b2b") {
    flagField = "sla_breach";
    for (const row of inputRows) {
      const staleHours = Number(row.hours_since_sync || 0);
      const listings = Number(row.active_listings || 0);
      const errorPct = Number(row.error_rate_pct || 0);
      const flags = [];
      if (staleHours > 24) flags.push("stale_feed");
      if (listings === 0) flags.push("zero_listings_drop");
      if (errorPct >= 5.0) flags.push("elevated_error_rate");
      results.push({
        tenant_id: String(row.tenant_id || "").trim(),
        portal: String(row.portal || "").trim(),
        market: String(row.market || "").trim(),
        active_listings: listings,
        hours_since_sync: staleHours,
        error_rate_pct: errorPct,
        sla_breach: flags.length > 0,
        flags,
      });
    }
  } else if (engine === "saas_churn_renewal") {
    flagField = "at_risk";
    for (const row of inputRows) {
      const daysToRenewal = Number(row.days_to_renewal ?? 999);
      const health = Number(row.health_score ?? 100);
      const loginDropPct = Number(row.login_drop_30d_pct || 0);
      const openP1 = Number(row.open_p1_tickets || 0);
      const flags = [];
      if (health < 60) flags.push("low_health_score");
      if (loginDropPct >= 40) flags.push("silent_account_drop");
      if (openP1 > 0) flags.push("open_p1_ticket");
      results.push({
        account_id: String(row.account_id || "").trim(),
        account_name: String(row.account_name || "").trim(),
        days_to_renewal: daysToRenewal,
        health_score: health,
        at_risk: daysToRenewal <= 60 && flags.length > 0,
        flags,
      });
    }
  } else if (engine === "saas_seat_utilization") {
    flagField = "action_required";
    for (const row of inputRows) {
      const purchased = Number(row.purchased_seats || 0);
      const active = Number(row.active_seats_30d || 0);
      const utilizationPct = purchased > 0 ? Number(((active / purchased) * 100).toFixed(2)) : 0;
      const daysToRenewal = Number(row.days_to_renewal ?? 999);
      const flags = [];
      if (utilizationPct < 55.0) flags.push("contraction_risk");
      if (utilizationPct >= 92.0) flags.push("expansion_upsell");
      results.push({
        account_id: String(row.account_id || "").trim(),
        account_name: String(row.account_name || "").trim(),
        utilization_pct: utilizationPct,
        days_to_renewal: daysToRenewal,
        action_required: daysToRenewal <= 90 && flags.length > 0,
        flags,
      });
    }
  }

  const flagged = results.filter((r) => Boolean(r[flagField]));
  return {
    engine,
    used_sample_rows: !(Array.isArray(rows) && rows.length > 0),
    rows_evaluated: results.length,
    flagged_count: flagged.length,
    flagged_rows: flagged,
    all_rows: results,
    full_ops_pack: pack
      ? {
          name: pack.name,
          price_usd: pack.price_usd,
          guide_url: pack.guide_url,
          gumroad_url: pack.gumroad_url,
        }
      : null,
  };
}

export function callTool(name, args = {}) {
  const safeArgs = args && typeof args === "object" && !Array.isArray(args) ? args : {};

  if (name === "list_ops_packs") {
    const category = safeArgs.category ? String(safeArgs.category).toLowerCase().trim() : "";
    const query = safeArgs.query ? String(safeArgs.query).toLowerCase().trim() : "";
    const maxPrice = safeArgs.max_price_usd !== undefined ? Number(safeArgs.max_price_usd) : null;
    const matched = PACKS.filter((p) => {
      if (category && p.category !== category) return false;
      if (maxPrice !== null && Number.isFinite(maxPrice) && p.price_usd > maxPrice) return false;
      if (query) {
        const hay = `${p.name} ${p.summary} ${p.category} ${(p.keywords || []).join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
    return toolOk({
      total_packs: matched.length,
      templates_repo: CATALOG.templates_repo,
      packs: matched,
    });
  }

  if (name === "get_ops_pack") {
    const id = String(safeArgs.identifier || "").toLowerCase().trim();
    if (!id) return toolErr("Missing required argument: identifier (pack slug or Gumroad code).");
    const pack = PACKS.find(
      (p) => p.slug.toLowerCase() === id || p.gumroad_code.toLowerCase() === id
    );
    if (!pack) return toolErr(`Ops Pack not found for identifier "${id}". Call list_ops_packs to see all 15 packs.`);
    const starter = pack.starter_workflow
      ? {
          workflow_id: pack.starter_workflow,
          n8n_url: `${CATALOG.templates_repo}/blob/main/workflows/n8n/${pack.starter_workflow}-starter.json`,
          make_url: `${CATALOG.templates_repo}/blob/main/workflows/make/${pack.starter_workflow}-starter.blueprint.json`,
        }
      : null;
    const river = (TIER1_RIVERS.artifacts || []).find((a) => a.slug === pack.slug) || null;
    return toolOk({ pack, starter_templates: starter, tier1_rivers: river });
  }

  if (name === "recommend_ops_pack") {
    const useCase = String(safeArgs.use_case || "").toLowerCase().trim();
    if (!useCase) return toolErr("Missing required argument: use_case.");
    const tokens = useCase.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    const limit = Math.min(10, Math.max(1, Number(safeArgs.limit || 3)));
    const scored = PACKS.map((p) => {
      const hay = `${p.name} ${p.summary} ${p.category} ${(p.keywords || []).join(" ")}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 2;
        if ((p.keywords || []).some((k) => k.includes(tok))) score += 3;
      }
      return { score, pack: p };
    })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.pack.price_usd - a.pack.price_usd)
      .slice(0, limit);

    return toolOk({
      use_case: safeArgs.use_case,
      matches: scored.map((s) => ({
        score: s.score,
        name: s.pack.name,
        price_usd: s.pack.price_usd,
        category: s.pack.category,
        guide_url: s.pack.guide_url,
        gumroad_url: s.pack.gumroad_url,
        starter_workflow: s.pack.starter_workflow,
      })),
    });
  }

  if (name === "audit_csv_snapshot") {
    const engine = String(safeArgs.engine || "").trim();
    if (!engine) {
      return toolErr(`Missing required argument: engine (${Object.keys(WORKFLOW_BY_ENGINE).join(", ")}).`);
    }
    try {
      return toolOk(runAuditEngine(engine, safeArgs.rows));
    } catch (err) {
      return toolErr(err.message);
    }
  }

  if (name === "get_workflow_template") {
    const wfId = String(safeArgs.workflow_id || "").trim();
    const platform = String(safeArgs.platform || "n8n").toLowerCase().trim();
    if (!WORKFLOWS[wfId]) {
      return toolErr(`Unknown workflow_id "${wfId}". Valid ids: ${Object.keys(WORKFLOWS).join(", ")}.`);
    }
    if (platform !== "n8n" && platform !== "make") {
      return toolErr(`Invalid platform "${platform}". Use "n8n" or "make".`);
    }
    const pack = PACKS.find((p) => p.starter_workflow === wfId);
    return toolOk({
      workflow_id: wfId,
      platform,
      license: "MIT",
      template: platform === "n8n" ? WORKFLOWS[wfId].n8n : WORKFLOWS[wfId].make,
      full_ops_pack: pack
        ? { name: pack.name, price_usd: pack.price_usd, guide_url: pack.guide_url, gumroad_url: pack.gumroad_url }
        : null,
    });
  }

  return toolErr(`Unknown tool "${name}".`);
}

export function handleRequest(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
    return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC request." } };
  }
  const { id, method, params } = msg;
  if (method === "notifications/initialized") return null;
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "initialize") {
    const reqProto = params?.protocolVersion;
    const protocolVersion = PROTOCOLS.includes(reqProto) ? reqProto : PROTOCOLS[0];
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: NAME, version: VERSION },
      },
    };
  }
  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: PUBLIC_TOOLS } };
  }
  if (method === "tools/call") {
    const toolName = params?.name;
    const toolArgs = params?.arguments || {};
    return { jsonrpc: "2.0", id, result: callTool(toolName, toolArgs) };
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } })}\n`
      );
      return;
    }
    const resp = handleRequest(msg);
    if (resp) process.stdout.write(`${JSON.stringify(resp)}\n`);
  });
}
