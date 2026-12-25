import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { handleRequest } from "../server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("initialize and tools/list expose 5 documented tools", () => {
  const init = handleRequest({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-11-25" },
  });
  assert.equal(init.result.protocolVersion, "2025-11-25");
  assert.equal(init.result.serverInfo.name, "ops-pack-mcp");

  const list = handleRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(list.result.tools.length, 5);
  const names = list.result.tools.map((t) => t.name);
  assert.deepEqual(names, [
    "list_ops_packs",
    "get_ops_pack",
    "recommend_ops_pack",
    "audit_csv_snapshot",
    "get_workflow_template",
  ]);
});

test("list_ops_packs returns all 15 packs and filters by category and price", () => {
  const all = handleRequest({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "list_ops_packs", arguments: {} },
  });
  assert.equal(all.result.isError, false);
  assert.equal(all.result.structuredContent.total_packs, 15);

  const cheap = handleRequest({
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: { name: "list_ops_packs", arguments: { max_price_usd: 99 } },
  });
  assert.equal(cheap.result.structuredContent.total_packs, 2);
});

test("get_ops_pack resolves by Gumroad code and returns verified links", () => {
  const res = handleRequest({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: { name: "get_ops_pack", arguments: { identifier: "nzumh" } },
  });
  assert.equal(res.result.isError, false);
  assert.equal(res.result.structuredContent.pack.price_usd, 149);
  assert.match(res.result.structuredContent.pack.gumroad_url, /^https:\/\/benthepythondev\.gumroad\.com\/l\/nzumh$/);
  assert.ok(res.result.structuredContent.starter_templates.n8n_url.includes("sec-form-d-deal-flow"));
});

test("recommend_ops_pack matches buyer intent queries", () => {
  const res = handleRequest({
    jsonrpc: "2.0",
    id: 6,
    method: "tools/call",
    params: { name: "recommend_ops_pack", arguments: { use_case: "catch competitor MAP price violations and stockouts" } },
  });
  assert.equal(res.result.isError, false);
  assert.equal(res.result.structuredContent.matches[0].category, "ecommerce");
});

test("audit_csv_snapshot runs all 10 deterministic engines on sample rows", () => {
  const expected = {
    sec_form_d: 2,
    construction_bid: 2,
    b2b_enrichment: 1,
    yahoo_finance: 2,
    price_map: 2,
    eu_uk_procurement: 2,
    district_rental_yield: 2,
    listingrail_b2b2b: 2,
    saas_churn_renewal: 2,
    saas_seat_utilization: 2,
  };
  for (const [engine, flaggedCount] of Object.entries(expected)) {
    const res = handleRequest({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "audit_csv_snapshot", arguments: { engine } },
    });
    assert.equal(res.result.isError, false, `${engine} failed`);
    assert.equal(res.result.structuredContent.flagged_count, flaggedCount, `${engine} flagged mismatch`);
    assert.match(res.result.structuredContent.full_ops_pack.gumroad_url, /^https:\/\/benthepythondev\.gumroad\.com\/l\//);
  }
});

test("get_workflow_template returns valid n8n and Make.com payloads", () => {
  const n8n = handleRequest({
    jsonrpc: "2.0",
    id: 20,
    method: "tools/call",
    params: { name: "get_workflow_template", arguments: { workflow_id: "yahoo-finance-ops", platform: "n8n" } },
  });
  assert.equal(n8n.result.isError, false);
  assert.ok(Array.isArray(n8n.result.structuredContent.template.nodes));

  const make = handleRequest({
    jsonrpc: "2.0",
    id: 21,
    method: "tools/call",
    params: { name: "get_workflow_template", arguments: { workflow_id: "yahoo-finance-ops", platform: "make" } },
  });
  assert.equal(make.result.isError, false);
  assert.ok(Array.isArray(make.result.structuredContent.template.flow));
});

test("registry manifests and JSON-LD are valid", () => {
  const serverJson = JSON.parse(fs.readFileSync(path.join(ROOT, "server.json"), "utf8"));
  assert.equal(serverJson.name, "io.github.benthepythondev00/ops-pack-mcp");
  const glamaJson = JSON.parse(fs.readFileSync(path.join(ROOT, "glama.json"), "utf8"));
  assert.deepEqual(glamaJson.maintainers, ["benthepythondev00"]);
  const jsonld = JSON.parse(fs.readFileSync(path.join(ROOT, "schema.jsonld"), "utf8"));
  assert.equal(jsonld["@context"], "https://schema.org");
  assert.equal(jsonld["@graph"].length, 2);
});
