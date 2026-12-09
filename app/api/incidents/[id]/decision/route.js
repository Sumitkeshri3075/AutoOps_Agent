import { NextResponse } from "next/server";
import { decide } from "@/lib/agent";
export const dynamic = "force-dynamic";

export async function POST(req, { params }) {
  const { id } = await params;
  const { decision } = await req.json();
  decide(id, decision === "reject" ? "reject" : "approve");
  return NextResponse.json({ ok: true });
}
