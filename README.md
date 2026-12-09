# AutoOps Commander

Autonomous incident-response agent: Triage -> Investigator -> Human approval gate -> Executor/Verifier, with a live reasoning trace and health metrics.

## Run
```bash
npm install
cp .env.example .env.local   # optional: add GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```
Without a key (or with "Demo mode" on) everything runs on deterministic simulated tools. With a key and demo mode off, Gemini (`@google/genai`) plans the sub-tasks, picks tools via function calling, and writes the summary; any Gemini error falls back to the deterministic path.

## Try it
1. Click **Checkout API 500 Spike**. Watch the trace: the first log search finds nothing and the agent adapts.
2. At the **Approval gate** click **Reject and re-plan** (safer alternative) or **Approve and execute**.
3. After approval, the right-hand metrics recover and an executive summary appears.

State persists in `data/incidents.json`. Delete it to reset.

## Layout
- `lib/scenarios.js` scenario data and metric model
- `lib/tools.js` tool implementations and Gemini function declarations
- `lib/agent.js` multi-agent loop, approval gate, verification
- `app/api/incidents` start/poll and `/[id]/decision` approve/reject
- `app/page.js` three-panel UI
