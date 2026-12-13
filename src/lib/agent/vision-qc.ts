import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { QcAiVerdict, SubPoStatus } from "@/generated/prisma/client";
import { getGeminiClient, getGeminiModel } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { InspectQcImageInputSchema } from "@/lib/agent/tool-contracts";
import { DomainError, recordQcInspectionResult } from "@/lib/agent/tools";

const VisionQcResponseSchema = z.object({
  aiVerdict: z.enum(["RECOMMEND_PASS", "RECOMMEND_REWORK"]),
  aiConfidence: z.number().int().min(0).max(100),
  checklist: z
    .array(
      z.object({
        item: z.string().min(1),
        passed: z.boolean(),
        observation: z.string().min(1),
      })
    )
    .min(1),
  aiSummary: z.string().min(1),
});

type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";

const MIME_BY_EXT: Record<string, SupportedImageMime> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function isPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower.endsWith(".local")
  ) {
    return true;
  }
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(lower)) {
    return true;
  }
  return false;
}

async function resolveImageToInlineData(imageUrl: string): Promise<{
  mimeType: SupportedImageMime;
  data: string;
}> {
  if (imageUrl.startsWith("data:")) {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
      imageUrl
    );
    if (!match) {
      throw new DomainError(
        "Format gambar data URL harus PNG, JPEG, atau WebP berbasis base64.",
        400
      );
    }
    return {
      mimeType: match[1] as SupportedImageMime,
      data: match[2].replace(/\s+/g, ""),
    };
  }

  // Allow relative paths only inside public/demo-qc for built-in synthetic demo samples.
  if (imageUrl.startsWith("/demo-qc/")) {
    const publicRoot = path.resolve(process.cwd(), "public", "demo-qc");
    const targetPath = path.resolve(
      publicRoot,
      imageUrl.replace(/^\/demo-qc\//, "")
    );
    if (!targetPath.startsWith(publicRoot + path.sep)) {
      throw new DomainError("Path sampel QC tidak valid.", 400);
    }
    const ext = path.extname(targetPath).toLowerCase();
    const mimeType = MIME_BY_EXT[ext];
    if (!mimeType) {
      throw new DomainError(
        "Sampel lokal harus berupa file .jpg, .jpeg, .png, atau .webp.",
        400
      );
    }
    const buffer = await readFile(targetPath);
    return { mimeType, data: buffer.toString("base64") };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(imageUrl);
  } catch {
    throw new DomainError("URL gambar QC tidak valid.", 400);
  }

  if (parsedUrl.protocol !== "https:" || isPrivateHost(parsedUrl.hostname)) {
    throw new DomainError(
      "URL gambar QC eksternal harus menggunakan HTTPS publik.",
      400
    );
  }

  const response = await fetch(parsedUrl.toString(), {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new DomainError(
      `Gagal mengunduh gambar QC (HTTP ${response.status}).`,
      400
    );
  }

  const contentType = (response.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
    throw new DomainError(
      "File dari URL eksternal harus bertipe image/jpeg, image/png, atau image/webp.",
      400
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength > 6 * 1024 * 1024) {
    throw new DomainError("Ukuran gambar QC melebihi batas 6 MB.", 413);
  }

  return {
    mimeType: contentType as SupportedImageMime,
    data: Buffer.from(arrayBuffer).toString("base64"),
  };
}

export async function runVisionQcAgent(rawInput: unknown) {
  const input = InspectQcImageInputSchema.parse(rawInput);

  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new DomainError(
      "GEMINI_API_KEY belum diisi di .env. Isi API key Google AI Studio untuk menjalankan Vision QC.",
      503
    );
  }

  const subPo = await prisma.subPo.findUnique({
    where: { id: input.subPoId },
    include: {
      workshop: true,
      order: true,
    },
  });

  if (!subPo) {
    throw new DomainError("Sub-PO tidak ditemukan.", 404);
  }
  if (
    subPo.status !== SubPoStatus.DISPATCHED &&
    subPo.status !== SubPoStatus.REWORK_REQUIRED
  ) {
    throw new DomainError(
      `Sub-PO ${subPo.poNumber} berstatus ${subPo.status}, belum siap untuk inspeksi QC baru.`,
      409
    );
  }

  const inlineImage = await resolveImageToInlineData(input.imageUrl);
  const spec = (subPo.order.productSpecJson ?? {}) as {
    garmentType?: string;
    style?: string;
    color?: string;
    qcChecklist?: string[];
  };

  const checklist =
    spec.qcChecklist && spec.qcChecklist.length > 0
      ? spec.qcChecklist
      : [
          "Kesesuaian warna dan bahan dengan spesifikasi",
          "Kerapihan jahitan dan sambungan",
          "Kebersihan permukaan dari noda atau cacat kain",
          "Kelengkapan finishing dan label ukuran",
        ];

  const prompt = [
    "Anda adalah agen Quality Control (QC) garmen untuk platform KonveksAI.",
    `Evaluasi foto sampel produksi dari ${subPo.workshop.name} untuk Sub-PO ${subPo.poNumber}.`,
    `Spesifikasi target: jenis=${spec.garmentType ?? "Garmen"}, gaya=${spec.style ?? "-"}, warna=${spec.color ?? "-"}.`,
    "Checklist QC yang wajib diperiksa:",
    ...checklist.map((item, idx) => `${idx + 1}. ${item}`),
    "Berikan penilaian jujur berdasarkan kondisi visual nyata pada foto. Jika tampak cacat jelas (noda, sobek, jahitan berantakan, warna melenceng jauh, atau bukan produk garmen yang sesuai), rekomendasikan RECOMMEND_REWORK.",
    "Ingat: keputusan Anda hanyalah rekomendasi untuk validator manusia di Approval Gate 2.",
  ].join("\n");

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: getGeminiModel(),
    input: [
      { type: "text", text: prompt },
      {
        type: "image",
        mime_type: inlineImage.mimeType,
        data: inlineImage.data,
      },
    ],
    generation_config: {
      thinking_level: "medium",
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          aiVerdict: {
            type: "string",
            enum: ["RECOMMEND_PASS", "RECOMMEND_REWORK"],
          },
          aiConfidence: { type: "integer" },
          checklist: {
            type: "array",
            items: {
              type: "object",
              properties: {
                item: { type: "string" },
                passed: { type: "boolean" },
                observation: { type: "string" },
              },
              required: ["item", "passed", "observation"],
            },
          },
          aiSummary: { type: "string" },
        },
        required: ["aiVerdict", "aiConfidence", "checklist", "aiSummary"],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new DomainError("Vision AI tidak mengembalikan hasil analisis.", 502);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new DomainError("Output JSON Vision AI tidak dapat diparsing.", 502);
  }

  const visionOutput = VisionQcResponseSchema.parse(parsedJson);

  return recordQcInspectionResult({
    subPoId: subPo.id,
    imageUrl: input.imageUrl,
    visionResult: {
      aiVerdict:
        visionOutput.aiVerdict === "RECOMMEND_PASS"
          ? QcAiVerdict.RECOMMEND_PASS
          : QcAiVerdict.RECOMMEND_REWORK,
      aiConfidence: visionOutput.aiConfidence,
      aiChecklistJson: visionOutput.checklist,
      aiSummary: visionOutput.aiSummary,
    },
  });
}
