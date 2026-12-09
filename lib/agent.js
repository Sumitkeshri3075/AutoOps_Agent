import { GoogleGenAI } from "@google/genai";
import { SCENARIOS, metricsAt } from "./scenarios";
import { DECLS, runTool } from "./tools";
import { getInc, patchInc, addEvent } from "./store";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MODEL = () => process.env.GEMINI_MODEL || "gemini-2.5-flash";
const key = () => { const k = process.env.GEMINI_API_KEY; return k && !k.startsWith("your_") ? k : null; };
export const hasKey = () => !!key();
const live = (inc) => !inc.demo && !!key();
const ev = (id, type, title, text, data) => addEvent(id, { type, title, text, data });
const ai = () => new GoogleGenAI({ apiKey: key() });

async function call(id, name, args, thought, adapt) {
  const inc = getInc(id);
  if (thought) ev(id, "thought", "Investigator Agent", thought);
  await sleep(900);
  const output = runTool(inc, name, args);
  ev(id, "tool", name, null, { input: args, output });
  if (output.matches === 0) { await sleep(500); ev(id, "adapt", "Adapting plan", adapt || "The query returned nothing. Broadening the search and trying a different angle."); }
  return output;
}

async function liveTriage(inc, sc) {
  const r = await ai().models.generateContent({
    model: MODEL(),
    contents: `You are a Triage Agent for an SRE team. Goal: "${inc.goal}". Return ONLY a JSON array of 3-4 short, concrete sub-task strings.`,
    config: { responseMimeType: "application/json" },
  });
  const arr = JSON.parse(r.text);
  if (!Array.isArray(arr) || !arr.length) throw new Error("empty plan");
  return arr.slice(0, 4).map(String);
}

async function liveInvestigate(id, inc, sc) {
  const client = ai();
  const contents = [{ role: "user", parts: [{ text: `Goal: ${inc.goal}\nService: ${sc.service}\nInvestigate with the tools (max 5 calls). If a search finds nothing, adapt and try another angle. Finish with one sentence stating the root cause.` }] }];
  const config = { tools: [{ functionDeclarations: DECLS }], systemInstruction: "You are an autonomous incident investigator. Always explain your next step briefly before calling a tool." };
  for (let i = 0; i < 6; i++) {
    const r = await client.models.generateContent({ model: MODEL(), contents, config });
    const calls = r.functionCalls || [];
    let text = ""; try { text = r.text || ""; } catch {}
    if (!calls.length) return text.trim() || sc.rootCause;
    contents.push(r.candidates[0].content);
    const parts = [];
    for (const c of calls) {
      const out = await call(id, c.name, c.args || {}, text || `Calling ${c.name}.`);
      text = "";
      parts.push({ functionResponse: { name: c.name, response: { output: out } } });
    }
    contents.push({ role: "user", parts });
  }
  return sc.rootCause;
}

async function propose(id, sc, idx) {
  const p = sc.proposals[idx % sc.proposals.length];
  const d = await call(id, "draft_patch_or_email", { kind: p.kind, subject: p.subject }, `Drafting remediation: ${p.title}`);
  patchInc(id, { status: "awaiting_approval", proposal: { title: p.title, impact: p.impact, kind: p.kind, subject: p.subject, draft: d.draft } });
  ev(id, "gate", "Human approval required", `Paused before high-impact action: ${p.title}`);
}

export async function startRun(id) {
  try {
    const inc = getInc(id), sc = SCENARIOS[inc.scenario];
    patchInc(id, { status: "triaging" });
    ev(id, "agent", "Triage Agent", "Breaking the goal into sub-tasks.");
    await sleep(900);
    let subtasks = sc.subtasks;
    if (live(inc)) subtasks = await liveTriage(inc, sc).catch((e) => { ev(id, "warn", "Gemini triage unavailable", `${e.message}. Using the deterministic plan.`); return sc.subtasks; });
    patchInc(id, { subtasks, status: "investigating" });
    ev(id, "plan", "Plan ready", subtasks.map((s, i) => `${i + 1}. ${s}`).join("\n"));

    let rootCause = sc.rootCause, done = false;
    if (live(inc)) {
      try { rootCause = await liveInvestigate(id, inc, sc); done = true; }
      catch (e) { ev(id, "warn", "Gemini investigation unavailable", `${e.message}. Switching to deterministic investigation.`); }
    }
    if (!done) for (const s of sc.script) await call(id, s.tool, s.args, s.thought, s.adapt);

    ev(id, "finding", "Root cause identified", rootCause);
    await propose(id, sc, 0);
  } catch (e) {
    ev(id, "warn", "Agent error", e.message);
    patchInc(id, { status: "failed" });
  }
}

export async function decide(id, decision) {
  try {
    const inc = getInc(id);
    if (!inc || inc.status !== "awaiting_approval") return;
    const sc = SCENARIOS[inc.scenario];
    if (decision === "reject") {
      ev(id, "reject", "Rejected by operator", `Rejected: ${inc.proposal.title}`);
      patchInc(id, { status: "investigating", rejects: (inc.rejects || 0) + 1 });
      await sleep(900);
      ev(id, "plan", "Re-planning", "Selecting a lower-risk alternative.");
      await propose(id, sc, (inc.rejects || 0) + 1);
      return;
    }
    ev(id, "approval", "Approved by operator", inc.proposal.title);
    patchInc(id, { status: "executing", recoveryStartedAt: Date.now() });
    ev(id, "agent", "Executor Agent", "Running the approved action.");
    await call(id, "execute_action", { action: inc.proposal.title, kind: inc.proposal.kind });
    patchInc(id, { status: "verifying" });
    ev(id, "agent", "Verifier Agent", "Waiting for metrics to settle before checking health.");
    await sleep(6500);
    const h = await call(id, "check_service_health", { service: sc.service }, "Verifying that the service has recovered.");
    if (h.status !== "healthy") { ev(id, "warn", "Verification failed", "Service is still degraded."); patchInc(id, { status: "failed" }); return; }
    const bad = sc.degraded;
    let summary = `Incident: ${sc.title}\nRoot cause: ${sc.rootCause}\nAction taken: ${inc.proposal.title}\nResult: p95 latency ${bad.p95} ms -> ${h.p95_ms} ms; error rate ${bad.err}% -> ${h.error_rate_pct}%.\nStatus: RESOLVED. Operator approval was required and given.`;
    if (live(getInc(id))) {
      try {
        const r = await ai().models.generateContent({ model: MODEL(), contents: `Write a 4-line executive incident summary (plain text, no markdown). Incident: ${sc.title}. Root cause: ${sc.rootCause}. Action: ${inc.proposal.title}. Before: p95 ${bad.p95}ms, errors ${bad.err}%. After: p95 ${h.p95_ms}ms, errors ${h.error_rate_pct}%.` });
        if (r.text) summary = r.text.trim();
      } catch {}
    }
    patchInc(id, { status: "resolved", summary });
    ev(id, "summary", "Executive summary", summary);
  } catch (e) {
    ev(id, "warn", "Agent error", e.message);
    patchInc(id, { status: "failed" });
  }
}
