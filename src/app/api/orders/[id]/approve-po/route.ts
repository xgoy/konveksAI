import { NextResponse } from "next/server";
import { dispatchPoAndLockEscrowTool } from "@/lib/agent/tools";
import { handleApiError } from "@/lib/api-error";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    const result = await dispatchPoAndLockEscrowTool({
      orderId: id,
      approvedBy:
        typeof body.approvedBy === "string" && body.approvedBy.trim()
          ? body.approvedBy.trim()
          : "Brand Production Lead",
      adjustedAllocations: body.adjustedAllocations,
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
