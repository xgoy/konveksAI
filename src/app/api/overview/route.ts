import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { getGeminiModel } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [workshops, materials, orders] = await Promise.all([
      prisma.workshop.findMany({
        orderBy: [{ isActive: "desc" }, { qcScore: "desc" }],
      }),
      prisma.material.findMany({
        orderBy: { sku: "asc" },
      }),
      prisma.order.findMany({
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
      }),
    ]);

    const activeWorkshops = workshops.filter((w) => w.isActive);
    const totalAvailableCapacity = activeWorkshops.reduce(
      (sum, w) => sum + w.availableCapacityPcs,
      0
    );
    const totalBulkSavingsIdr = orders.reduce(
      (sum, o) => sum + (o.bulkSavingsIdr ?? 0),
      0
    );
    const pendingGateCount = orders.filter(
      (o) =>
        o.agentState === "WAITING_PO_APPROVAL" ||
        o.agentState === "WAITING_QC_APPROVAL"
    ).length;

    const webhookChannel =
      process.env.TELEGRAM_BOT_TOKEN?.trim() &&
      process.env.TELEGRAM_CHAT_ID?.trim()
        ? "telegram"
        : process.env.DISCORD_WEBHOOK_URL?.trim()
          ? "discord"
          : "sandbox";

    return NextResponse.json({
      workshops,
      materials,
      orders,
      metrics: {
        activeWorkshopCount: activeWorkshops.length,
        totalWorkshopCount: workshops.length,
        totalAvailableCapacity,
        orderCount: orders.length,
        pendingGateCount,
        totalBulkSavingsIdr,
      },
      environment: {
        aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        geminiModel: getGeminiModel(),
        webhookChannel,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
