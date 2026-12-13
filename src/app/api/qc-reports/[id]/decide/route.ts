import { NextResponse } from "next/server";
import { finalizeQcAndEscrowTool } from "@/lib/agent/tools";
import { handleApiError } from "@/lib/api-error";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const result = await finalizeQcAndEscrowTool({
      qcReportId: id,
      humanDecision: body.humanDecision,
      approvedBy:
        typeof body.approvedBy === "string" && body.approvedBy.trim()
          ? body.approvedBy.trim()
          : "PIC Quality Control",
      humanNotes: body.humanNotes,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
