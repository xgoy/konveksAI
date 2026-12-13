import { NextResponse } from "next/server";
import { runProductionPlanningAgent } from "@/lib/agent/orchestrator";
import { handleApiError } from "@/lib/api-error";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = await runProductionPlanningAgent(body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
