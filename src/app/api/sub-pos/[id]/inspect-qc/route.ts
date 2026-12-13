import { NextResponse } from "next/server";
import { runVisionQcAgent } from "@/lib/agent/vision-qc";
import { handleApiError } from "@/lib/api-error";

export const maxDuration = 60;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const result = await runVisionQcAgent({
      subPoId: id,
      imageUrl: body.imageUrl,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
