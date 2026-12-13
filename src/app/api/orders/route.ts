import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: "desc" },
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

    return NextResponse.json({ orders });
  } catch (error) {
    return handleApiError(error);
  }
}
