import { NextResponse } from "next/server";
import { DomainError } from "@/lib/agent/tools";
import { handleApiError } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id }, { orderCode: id }],
      },
      include: {
        subPos: {
          include: {
            workshop: true,
            qcReports: { orderBy: { createdAt: "desc" } },
          },
          orderBy: { poNumber: "asc" },
        },
        escrowEntries: { orderBy: { createdAt: "asc" } },
        agentSteps: { orderBy: { stepOrder: "asc" } },
      },
    });

    if (!order) {
      throw new DomainError("Order tidak ditemukan.", 404);
    }

    return NextResponse.json({ order });
  } catch (error) {
    return handleApiError(error);
  }
}
