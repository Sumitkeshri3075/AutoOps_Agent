import { Type } from "@google/genai";
import { SCENARIOS, metricsAt } from "./scenarios";

const S = (d) => ({ type: Type.STRING, description: d });
export const DECLS = [
  { name: "check_service_health", description: "Get current status, p95 latency, error rate and saturation of a service.", parameters: { type: Type.OBJECT, properties: { service: S("service name") }, required: ["service"] } },
  { name: "check_server_logs", description: "Search recent server logs for a keyword or phrase.", parameters: { type: Type.OBJECT, properties: { service: S("service name"), query: S("search phrase") }, required: ["service", "query"] } },
  { name: "query_recent_commits", description: "List recent commits/deploys for a service.", parameters: { type: Type.OBJECT, properties: { service: S("service name"), since: S("time window, e.g. 6h") }, required: ["service"] } },
  { name: "draft_patch_or_email", description: "Draft a patch/revert plan or an incident email.", parameters: { type: Type.OBJECT, properties: { kind: S("patch or email"), subject: S("short subject") }, required: ["kind", "subject"] } },
];

// Simulated tools (the same ones are used in demo and Gemini mode so the demo is always reliable).
export function runTool(inc, name, args = {}) {
  const sc = SCENARIOS[inc.scenario];
  const m = metricsAt(inc);
  switch (name) {
    case "check_service_health":
      return { service: sc.service, status: m.err > 2 ? "degraded" : "healthy", p95_ms: m.p95, error_rate_pct: m.err, saturation_pct: m.sat, checked_at: new Date().toISOString() };
    case "check_server_logs":
      return sc.logPattern.test(args.query || "") ? { matches: sc.logs.length * 137, sample: sc.logs } : { matches: 0, sample: [], note: "No log lines matched this query" };
    case "query_recent_commits":
      return { commits: sc.commits };
    case "draft_patch_or_email": {
      const p = sc.proposals.find((x) => x.subject === args.subject) || sc.proposals[0];
      return { kind: p.kind, subject: p.subject, draft: p.body };
    }
    case "execute_action":
      return { ok: true, action: args.action, executed_at: new Date().toISOString(), detail: sc.execDetail };
    default:
      return { error: `Unknown tool ${name}` };
  }
}
