import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError } from "@/lib/agent/tools";

export function handleApiError(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Validasi input gagal.",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 }
    );
  }

  const rawMessage =
    error instanceof Error ? error.message : "Terjadi kesalahan internal server.";

  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(rawMessage)) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY ditolak oleh Google AI Studio. Periksa kembali nilai GEMINI_API_KEY di .env.",
      },
      { status: 401 }
    );
  }

  if (/RESOURCE_EXHAUSTED|429|quota/i.test(rawMessage)) {
    return NextResponse.json(
      {
        error:
          "Kuota panggilan Gemini API sementara habis (HTTP 429). Tunggu beberapa saat lalu coba lagi.",
      },
      { status: 429 }
    );
  }

  return NextResponse.json({ error: rawMessage }, { status: 500 });
}
