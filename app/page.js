"use client";
import { useEffect, useRef, useState } from "react";
import { Activity, AlertTriangle, Brain, Check, CheckCircle2, Flag, Loader2, Play, Server, ShieldAlert, Wrench, X, Zap, KeyRound, GitCommit, ScrollText, HeartPulse, FileText, ShieldCheck } from "lucide-react";

const SCENARIOS = [
  { id: "checkout", title: "Checkout API 500 Spike", desc: "Error rate 18%, p95 latency 2.8 s", icon: Server },
  { id: "login", title: "Suspicious Login Surge", desc: "40x failed logins on auth-service", icon: ShieldAlert },
];
const TOOLS = [
  { name: "check_server_logs", icon: ScrollText }, { name: "query_recent_commits", icon: GitCommit },
  { name: "check_service_health", icon: HeartPulse }, { name: "draft_patch_or_email", icon: FileText },
];
const STYLE = {
  agent: [Brain, "text-sig"], plan: [Flag, "text-sig"], thought: [Brain, "text-violet-300"], tool: [Wrench, "text-ok"],
  adapt: [AlertTriangle, "text-amber"], finding: [Zap, "text-amber"], gate: [ShieldAlert, "text-bad"],
  approval: [Check, "text-ok"], reject: [X, "text-bad"], warn: [AlertTriangle, "text-amber"], summary: [CheckCircle2, "text-ok"],
};
const STATUS = { triaging: "Triage", investigating: "Investigating", awaiting_approval: "Awaiting approval", executing: "Executing", verifying: "Verifying", resolved: "Resolved", failed: "Failed" };
const BUSY = ["triaging", "investigating", "executing", "verifying"];

function Spark({ data, color }) {
  if (data.length < 2) return <svg className="h-10 w-full" />;
  const max = Math.max(...data), min = Math.min(...data), r = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${36 - ((v - min) / r) * 32}`).join(" ");
  return <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-10 w-full"><polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" /></svg>;
}

function Metric({ label, value, unit, hist, bad, goodAt }) {
  const color = bad ? "#F0707A" : "#6FD39A";
  return (
    <div className="rounded-md border border-line bg-panel p-3">
      <div className="flex items-baseline justify-between"><span className="text-xs text-mute">{label}</span><span className="mono text-xl font-semibold" style={{ color }}>{value}<span className="text-xs text-mute"> {unit}</span></span></div>
      <Spark data={hist} color={color} />
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState({ incident: null, metrics: { p95: 0, err: 0, sat: 0 }, hasKey: false, history: [] });
  const [id, setId] = useState("");
  const [demo, setDemo] = useState(true);
  const [goal, setGoal] = useState("");
  const [hist, setHist] = useState({ p95: [], err: [], sat: [] });
  const [err, setErr] = useState("");
  const endRef = useRef(null);
  const inc = data.incident;

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const d = await (await fetch(`/api/incidents?id=${id}`, { cache: "no-store" })).json();
        if (stop) return;
        setData(d);
        if (!id && d.incident) setId(d.incident.id);
        setHist((h) => ({ p95: [...h.p95, d.metrics.p95].slice(-40), err: [...h.err, d.metrics.err].slice(-40), sat: [...h.sat, d.metrics.sat].slice(-40) }));
      } catch (e) { setErr("Cannot reach the server."); }
    };
    tick(); const t = setInterval(tick, 900);
    return () => { stop = true; clearInterval(t); };
  }, [id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [inc?.events?.length]);

  const start = async (scenario) => {
    setErr("");
    if (scenario === "custom" && !goal.trim()) { setErr("Describe the incident goal first."); return; }
    const r = await fetch("/api/incidents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario, goal: scenario === "custom" ? goal : "", demo }) });
    const { id: nid } = await r.json();
    setHist({ p95: [], err: [], sat: [] }); setId(nid);
  };
  const decide = (decision) => fetch(`/api/incidents/${inc.id}/decision`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }) });

  const busy = inc && BUSY.includes(inc.status);
  const m = data.metrics;
  const degraded = m.err > 2;
  const effectiveDemo = demo || !data.hasKey;

  return (
    <main className="grid h-screen grid-cols-1 gap-3 overflow-auto p-3 lg:grid-cols-[300px_1fr_340px] lg:overflow-hidden">
      {/* Left */}
      <aside className="flex flex-col gap-4 overflow-auto rounded-md border border-line bg-panel p-4">
        <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-sig" /><h1 className="text-lg font-semibold">AutoOps Commander</h1></div>
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-mute">Launch an incident</h2>
          {SCENARIOS.map((s) => (
            <button key={s.id} disabled={busy} onClick={() => start(s.id)} className="flex items-start gap-3 rounded-md border border-line bg-ink p-3 text-left transition hover:border-sig disabled:opacity-40">
              <s.icon className="mt-0.5 h-4 w-4 shrink-0 text-amber" /><span><span className="block text-sm font-medium">{s.title}</span><span className="text-xs text-mute">{s.desc}</span></span>
            </button>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-mute">Or describe your own goal</h2>
          <textarea value={goal} onChange={(e) => setGoal(e.target.value)} rows={3} placeholder="e.g. Search latency doubled after the 3pm deploy" className="rounded-md border border-line bg-ink p-2 text-sm placeholder:text-mute/60" />
          <button disabled={busy} onClick={() => start("custom")} className="flex items-center justify-center gap-2 rounded-md bg-sig px-3 py-2 text-sm font-medium text-ink transition hover:brightness-110 disabled:opacity-40"><Play className="h-4 w-4" />Run agent</button>
          {err && <p className="text-xs text-bad" role="alert">{err}</p>}
        </section>
        <label className="flex cursor-pointer items-center justify-between rounded-md border border-line bg-ink p-3">
          <span><span className="block text-sm font-medium">Demo mode (simulated tools)</span><span className="text-xs text-mute">{data.hasKey ? "Turn off to let Gemini plan and call tools." : "No GEMINI_API_KEY found. Running in demo mode."}</span></span>
          <input type="checkbox" checked={effectiveDemo} disabled={!data.hasKey} onChange={(e) => setDemo(e.target.checked)} className="h-4 w-4 accent-[#5EC4D6]" />
        </label>
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-mute">Connected tools</h2>
          <div className="flex items-center gap-2 text-xs"><KeyRound className="h-3.5 w-3.5 text-mute" /><span className={data.hasKey ? "text-ok" : "text-amber"}>{data.hasKey ? "Gemini key detected" : "Gemini: deterministic fallback"}</span></div>
          {TOOLS.map((t) => (
            <div key={t.name} className="flex items-center justify-between rounded border border-line px-2 py-1.5"><span className="mono flex items-center gap-2 text-xs"><t.icon className="h-3.5 w-3.5 text-mute" />{t.name}</span><span className="flex items-center gap-1 text-xs text-ok"><span className="h-1.5 w-1.5 rounded-full bg-ok" />simulated</span></div>
          ))}
        </section>
        {data.history.length > 1 && (
          <section className="flex flex-col gap-1">
            <h2 className="text-sm font-medium text-mute">Past runs</h2>
            {data.history.map((h) => (<button key={h.id} onClick={() => { setId(h.id); setHist({ p95: [], err: [], sat: [] }); }} className={`truncate rounded px-2 py-1 text-left text-xs hover:bg-ink ${h.id === inc?.id ? "text-sig" : "text-mute"}`}>{h.title} ({STATUS[h.status] || h.status})</button>))}
          </section>
        )}
      </aside>

      {/* Center */}
      <section className="flex min-h-[60vh] flex-col overflow-hidden rounded-md border border-line bg-panel">
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <div><h2 className="text-sm font-semibold">Agent thought and tool trace</h2><p className="max-w-[48ch] truncate text-xs text-mute">{inc ? inc.goal : "Launch a scenario to watch the agent work."}</p></div>
          {inc && <span className="flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs">{busy && <Loader2 className="h-3 w-3 animate-spin text-sig" />}{STATUS[inc.status]}</span>}
        </header>
        <div className="flex-1 overflow-auto p-4">
          {!inc && <div className="mt-16 text-center text-sm text-mute">No incident yet. Pick a scenario on the left to start.</div>}
          <ol className="flex flex-col gap-4">
            {inc?.events.map((e) => {
              const [Icon, color] = STYLE[e.type] || STYLE.agent;
              return (
                <li key={e.n} className="flex gap-3">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2"><span className={`mono text-sm font-medium ${color}`}>{e.title}</span><span className="mono text-[11px] text-mute">{new Date(e.ts).toLocaleTimeString()}</span></div>
                    {e.text && <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-[#D6DEE8]">{e.text}</p>}
                    {e.data && (
                      <details open className="mt-1"><summary className="cursor-pointer text-xs text-mute">Input and output</summary>
                        <pre className="mono mt-1 max-h-56 overflow-auto rounded border border-line bg-ink p-2 text-xs text-[#B8C7D9]">{JSON.stringify(e.data, null, 2)}</pre></details>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <div ref={endRef} />
        </div>
      </section>

      {/* Right */}
      <aside className="flex flex-col gap-3 overflow-auto">
        <div className="rounded-md border border-line bg-panel p-3">
          <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">System health</h2>
            <span className={`rounded-full px-2 py-0.5 text-xs ${degraded ? "bg-bad/15 text-bad" : "bg-ok/15 text-ok"}`}>{degraded ? "Degraded" : "Healthy"}</span></div>
          <div className="flex flex-col gap-2">
            <Metric label="p95 latency" value={m.p95} unit="ms" hist={hist.p95} bad={m.p95 > 600} />
            <Metric label="Error rate" value={m.err} unit="%" hist={hist.err} bad={m.err > 2} />
            <Metric label="Resource saturation" value={m.sat} unit="%" hist={hist.sat} bad={m.sat > 80} />
          </div>
        </div>
        <div className={`rounded-md border p-3 ${inc?.status === "awaiting_approval" ? "border-amber bg-amber/5" : "border-line bg-panel"}`}>
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-amber" />Approval gate</h2>
          {inc?.status === "awaiting_approval" ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{inc.proposal.title}</p><span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] ${inc.proposal.impact === "high" ? "bg-bad/15 text-bad" : "bg-amber/15 text-amber"}`}>{inc.proposal.impact} impact</span></div>
              <pre className="mono max-h-48 overflow-auto whitespace-pre-wrap rounded border border-line bg-ink p-2 text-xs text-[#B8C7D9]">{inc.proposal.draft}</pre>
              <button onClick={() => decide("approve")} className="flex items-center justify-center gap-2 rounded-md bg-ok px-3 py-2 text-sm font-medium text-ink hover:brightness-110"><Check className="h-4 w-4" />Approve and execute</button>
              <button onClick={() => decide("reject")} className="flex items-center justify-center gap-2 rounded-md border border-bad px-3 py-2 text-sm font-medium text-bad hover:bg-bad/10"><X className="h-4 w-4" />Reject and re-plan</button>
            </div>
          ) : (
            <p className="text-xs text-mute">{!inc ? "Nothing to approve yet." : inc.status === "resolved" ? "Action approved and executed. Service verified healthy." : inc.status === "failed" ? "The run failed. Check the trace for details." : BUSY.includes(inc.status) ? "The agent pauses here before any high-impact action." : ""}</p>
          )}
        </div>
        {inc?.summary && (
          <div className="rounded-md border border-ok/40 bg-ok/5 p-3"><h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-ok"><CheckCircle2 className="h-4 w-4" />Executive summary</h2><p className="whitespace-pre-wrap text-xs leading-relaxed">{inc.summary}</p></div>
        )}
      </aside>
    </main>
  );
}
