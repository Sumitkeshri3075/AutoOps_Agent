export const SCENARIOS = {
  checkout: {
    id: "checkout", title: "Checkout API 500 Spike", service: "checkout-api",
    goal: "Checkout API has returned HTTP 500 for ~18% of requests since 14:02 UTC. Find the root cause and restore service.",
    subtasks: ["Confirm blast radius and current health of checkout-api", "Search logs for the dominant error signature", "Correlate the signature with recent commits and deploys", "Draft a fix and get operator approval before deploying"],
    degraded: { p95: 2840, err: 18.4, sat: 100 }, healthy: { p95: 180, err: 0.4, sat: 41 },
    logPattern: /pool|connection|exhaust/i,
    logs: ["ERR 14:03:11 HikariPool-1 - Connection not available, timed out after 30000ms", "ERR 14:03:12 OrderHistoryPrefetch: connection leaked (never released)", "ERR 14:03:14 POST /checkout 500 - pool exhausted (100/100)"],
    commits: [{ sha: "a91f3c2", msg: "feat: prefetch order history during checkout", author: "m.rao", age: "47m ago" }, { sha: "7be21d0", msg: "chore: bump logging lib", author: "s.iyer", age: "5h ago" }],
    script: [
      { tool: "check_service_health", args: { service: "checkout-api" }, thought: "Start by confirming scope: is the service degraded, and how badly?" },
      { tool: "check_server_logs", args: { service: "checkout-api", query: "payment gateway timeout" }, thought: "5xx spikes in checkout often come from the payment gateway. Checking that hypothesis first.", adapt: "No gateway timeouts found, so the payment-gateway hypothesis is rejected. Health showed saturation at 100%, so I'm pivoting to database connection errors." },
      { tool: "check_server_logs", args: { service: "checkout-api", query: "connection pool exhausted" }, thought: "Searching for connection pool errors instead." },
      { tool: "query_recent_commits", args: { service: "checkout-api", since: "6h" }, thought: "Pool leak began around 14:00. Looking for changes shipped just before that." },
    ],
    rootCause: "Commit a91f3c2 added an order-history prefetch that never releases its DB connection, exhausting the pool (100/100).",
    proposals: [
      { title: "Deploy hotfix: revert a91f3c2", impact: "high", kind: "patch", subject: "Revert a91f3c2 and redeploy checkout-api (canary, then 100%)", body: "git revert a91f3c2 --no-edit\n# removes OrderHistoryPrefetch, which leaks connections\n./deploy checkout-api --strategy canary --promote-after 3m\n# rollback trigger: error_rate > 2% for 60s" },
      { title: "Safer option: rolling restart + temporary pool increase", impact: "medium", kind: "patch", subject: "Rolling restart of checkout-api and raise DB pool 100 -> 150", body: "kubectl rollout restart deploy/checkout-api\nkubectl set env deploy/checkout-api DB_POOL_MAX=150\n# buys time; follow up with a proper fix for a91f3c2" },
    ],
    execDetail: "Rollout complete: 12/12 pods healthy on the new revision.",
  },
  login: {
    id: "login", title: "Suspicious Login Surge", service: "auth-service",
    goal: "Failed logins on auth-service jumped 40x in 10 minutes. Determine whether this is an attack and contain it.",
    subtasks: ["Check auth-service health and login error rate", "Search logs for failed-login patterns and source IPs", "Check whether a recent change weakened login protections", "Draft containment steps and an incident report for approval"],
    degraded: { p95: 1450, err: 9.2, sat: 91 }, healthy: { p95: 140, err: 0.3, sat: 38 },
    logPattern: /failed|credential|brute|login/i,
    logs: ["WARN 09:41:02 /login failed for 1,204 distinct users from ASN 64496", "WARN 09:41:05 rate limit 600/min per IP not triggered (limit raised)", "WARN 09:41:09 14,310 failed attempts in last 10m, 3 successful logins from new devices"],
    commits: [{ sha: "c4d8e17", msg: "fix: loosen /login rate limit to 600/min for load test", author: "d.mehta", age: "2h ago" }],
    script: [
      { tool: "check_service_health", args: { service: "auth-service" }, thought: "Check whether the surge is hurting the service itself." },
      { tool: "check_server_logs", args: { service: "auth-service", query: "password reset abuse" }, thought: "Surges like this are sometimes reset-flow abuse. Ruling that out.", adapt: "No reset-flow activity. The pattern points to /login directly, so I'm searching for failed-login signatures." },
      { tool: "check_server_logs", args: { service: "auth-service", query: "failed login credential stuffing" }, thought: "Looking for the failed-login signature and source." },
      { tool: "query_recent_commits", args: { service: "auth-service", since: "6h" }, thought: "Why weren't existing protections triggered? Checking recent config changes." },
    ],
    rootCause: "A credential-stuffing campaign from ASN 64496 is exploiting the /login rate limit that commit c4d8e17 raised to 600/min.",
    proposals: [
      { title: "Send incident report + restore rate limit + block ASN", impact: "high", kind: "email", subject: "[SEV-2] Credential stuffing against auth-service: containment in progress", body: "To: security@company.com\n\nSummary: ~14k failed logins in 10 min from ASN 64496; 3 suspicious successful logins.\nCause: rate limit on /login raised to 600/min (c4d8e17).\nActions: restore limit to 20/min, block ASN 64496, force reset for the 3 affected accounts." },
      { title: "Safer option: require MFA for new devices", impact: "medium", kind: "email", subject: "[SEV-2] Temporary MFA enforcement for new devices", body: "To: security@company.com\n\nEnabling mandatory MFA for logins from unrecognized devices until the rate limit is restored." },
    ],
    execDetail: "Rate limit restored to 20/min, ASN 64496 blocked, report delivered to 4 recipients.",
  },
  custom: {
    id: "custom", title: "Custom goal", service: "custom-service",
    goal: "Investigate the reported issue.",
    subtasks: ["Check the health of the affected service", "Search logs for errors related to the goal", "Review recent changes", "Draft a remediation for approval"],
    degraded: { p95: 2100, err: 12.5, sat: 88 }, healthy: { p95: 160, err: 0.5, sat: 40 },
    logPattern: /error|exception|timeout|fail/i,
    logs: ["ERR upstream timeout after 5000ms (x312)", "ERR retry storm detected on dependency cache-01"],
    commits: [{ sha: "e5a10b9", msg: "feat: increase client retry count to 8", author: "dev", age: "1h ago" }],
    script: [
      { tool: "check_service_health", args: { service: "custom-service" }, thought: "Establish the current health baseline." },
      { tool: "check_server_logs", args: { service: "custom-service", query: "kernel panic" }, thought: "Rule out host-level failure first.", adapt: "No host-level faults. Broadening the search to application errors and timeouts." },
      { tool: "check_server_logs", args: { service: "custom-service", query: "error timeout" }, thought: "Searching application errors." },
      { tool: "query_recent_commits", args: { service: "custom-service", since: "6h" }, thought: "Checking recent changes that could explain the errors." },
    ],
    rootCause: "Commit e5a10b9 raised the client retry count to 8, creating a retry storm against the cache dependency.",
    proposals: [
      { title: "Deploy hotfix: revert e5a10b9", impact: "high", kind: "patch", subject: "Revert e5a10b9 (retry count 8 -> 3) and redeploy", body: "git revert e5a10b9 --no-edit\n./deploy custom-service --strategy canary" },
      { title: "Safer option: lower retry count via config flag", impact: "medium", kind: "patch", subject: "Set RETRY_MAX=3 via runtime config", body: "config set custom-service RETRY_MAX=3 --live" },
    ],
    execDetail: "Change applied to all instances.",
  },
};

export function metricsAt(inc) {
  const sc = SCENARIOS[inc?.scenario] || SCENARIOS.custom;
  let k = inc ? 1 : 0;
  if (inc?.recoveryStartedAt) k = 1 - Math.min(1, (Date.now() - inc.recoveryStartedAt) / 6000);
  const j = () => 1 + (Math.random() - 0.5) * 0.06;
  const mix = (a, b) => a + (b - a) * k;
  return {
    p95: Math.round(mix(sc.healthy.p95, sc.degraded.p95) * j()),
    err: +(mix(sc.healthy.err, sc.degraded.err) * j()).toFixed(1),
    sat: Math.round(Math.min(100, mix(sc.healthy.sat, sc.degraded.sat) * j())),
  };
}
