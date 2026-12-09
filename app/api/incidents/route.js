import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { SCENARIOS, metricsAt } from "@/lib/scenarios";
import { createInc, getInc, listInc } from "@/lib/store";
import { startRun, hasKey } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const id = new URL(req.url).searchParams.get("id");
  const list = listInc();
  const incident = (id && getInc(id)) || list[0] || null;
  return NextResponse.json({
    incident, metrics: metricsAt(incident), hasKey: hasKey(),
    history: list.slice(0, 8).map((i) => ({ id: i.id, title: i.title, status: i.status })),
  });
}

export async function POST(req) {
  const { scenario = "custom", goal, demo = true } = await req.json();
  const sc = SCENARIOS[scenario] || SCENARIOS.custom;
  const text = (goal || "").trim() || sc.goal;
  const inc = createInc({
    id: randomUUID(), scenario: sc.id, title: scenario === "custom" ? `Custom: ${text.slice(0, 48)}` : sc.title,
    goal: text, demo: !!demo || !hasKey(), status: "triaging", createdAt: Date.now(), events: [], subtasks: [], rejects: 0,
  });
  startRun(inc.id);
  return NextResponse.json({ id: inc.id });
}
