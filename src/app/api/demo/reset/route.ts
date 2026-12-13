import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";
import { resetDemoDatabase } from "@/lib/seed-data";

export async function POST() {
  try {
    await resetDemoDatabase(prisma);
    return NextResponse.json({
      reset: true,
      message: "Data demo sintetis berhasil dikembalikan ke kondisi awal.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
