import { z } from "zod";
import { AgentPhase, AgentStepStatus, Prisma } from "@/generated/prisma/client";
import { getGeminiClient, getGeminiModel } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import {
  PLANNING_INTERACTION_TOOLS,
  PLANNING_TOOL_NAMES,
} from "@/lib/agent/tool-contracts";
import {
  calculateBomAndSplitTool,
  DomainError,
  proposeProductionPlanTool,
  queryWorkshopsTool,
  type BomAndSplitResult,
  type RecordedStep,
} from "@/lib/agent/tools";

export const PlanOrderRequestSchema = z.object({
  brandName: z.string().trim().min(2).max(120).default("Sora Wear Lokal (Demo)"),
  promptText: z.string().trim().min(10).max(1500),
});

const CoercedPosInt = z.coerce
  .number()
  .finite()
  .transform((value) => Math.round(value))
  .refine((value) => value > 0, "Harus bilangan positif.");

const ProposeArgsFromModelSchema = z.object({
  brandName: z.string().min(1).optional(),
  promptText: z.string().min(1).optional(),
  garmentType: z.enum(["KEMEJA", "KAOS", "JAKET", "CELANA"]),
  style: z.string().min(1),
  color: z.string().min(1),
  materialSku: z.string().min(1),
  totalQty: CoercedPosInt,
  deadlineDays: CoercedPosInt,
  maxBudgetIdr: CoercedPosInt,
  qcChecklist: z.array(z.string().min(1)).min(1),
});

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

type InteractionFunctionResultInput = {
  type: "function_result";
  name: string;
  call_id: string;
  result: { type: "text"; text: string }[];
};

export async function runProductionPlanningAgent(rawInput: unknown) {
  const input = PlanOrderRequestSchema.parse(rawInput);

  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new DomainError(
      "GEMINI_API_KEY belum diisi di .env. Isi API key Google AI Studio untuk menjalankan Agentic Planner.",
      503
    );
  }

  const materials = await prisma.material.findMany({
    orderBy: { sku: "asc" },
  });

  const materialCatalogText = materials
    .map(
      (m) =>
        `- ${m.sku}: ${m.name} (kategori=${m.category}, ${m.metersPerPcs}m/pcs, eceran=Rp${m.retailPriceIdr}, grosir=Rp${m.bulkPriceIdr} min ${m.bulkMinQty}m)`
    )
    .join("\n");

  const systemInstruction = [
    "Anda adalah KonveksAI Production Planner Agent untuk klaster konveksi garmen Indonesia.",
    "Tugas Anda adalah memecah instruksi produksi dari brand lokal menjadi rencana produksi terukur dengan memanggil tool secara berurutan:",
    "1. Panggil `query_workshops` untuk mencari konveksi aktif yang cocok. Jika `canMeetQty` bernilai false, turunkan `minQcScore` (misal ke 80) atau hapus filter kota lalu panggil lagi.",
    "2. Panggil `calculate_bom_and_split` memakai `materialSku` yang valid dari katalog dan daftar `workshopCodes` dari hasil langkah 1.",
    "3. Panggil `propose_production_plan` dengan `qcChecklist` berisi 4 poin inspeksi visual spesifik agar sistem menyimpan draf dan berhenti di Approval Gate 1.",
    "Jangan pernah mengarang harga, kapasitas, atau SKU di luar hasil tool. Gunakan Bahasa Indonesia ringkas.",
    "",
    "Katalog Material Valid:",
    materialCatalogText,
  ].join("\n");

  const ai = getGeminiClient();
  const model = getGeminiModel();

  let turnInput: string | InteractionFunctionResultInput[] = `Brand: ${input.brandName}\nInstruksi Produksi: ${input.promptText}`;
  let previousInteractionId: string | undefined;

  const recordedSteps: RecordedStep[] = [];
  let lastBomResult: BomAndSplitResult | null = null;

  const maxTurns = 6;
  for (let turn = 0; turn < maxTurns; turn += 1) {
    // Tools, system_instruction, and generation_config are interaction-scoped and re-sent each turn.
    const interaction = await ai.interactions.create({
      model,
      input: turnInput,
      system_instruction: systemInstruction,
      tools: PLANNING_INTERACTION_TOOLS,
      generation_config: {
        thinking_level: "medium",
        tool_choice: {
          allowed_tools: {
            mode: "any",
            tools: PLANNING_TOOL_NAMES,
          },
        },
      },
      ...(previousInteractionId
        ? { previous_interaction_id: previousInteractionId }
        : {}),
    });

    const steps = interaction.steps ?? [];
    const functionCalls = steps.filter(
      (step): step is Extract<(typeof steps)[number], { type: "function_call" }> =>
        step.type === "function_call"
    );

    if (functionCalls.length === 0) {
      throw new DomainError(
        interaction.output_text?.trim() ||
          "Agen selesai merespons tanpa menyusun rencana produksi. Perjelas jumlah pcs, jenis pakaian, deadline, dan budget.",
        422
      );
    }

    const functionResults: InteractionFunctionResultInput[] = [];

    for (const call of functionCalls) {
      const toolName = call.name;
      const callId = call.id;
      const args = (call.arguments ?? {}) as Record<string, unknown>;

      if (toolName === "query_workshops") {
        try {
          const result = await queryWorkshopsTool(args);
          recordedSteps.push({
            phase: AgentPhase.PLANNING,
            toolName,
            reasoningNote: `Menemukan ${result.matchedCount} konveksi aktif dengan total kapasitas tersedia ${result.combinedAvailableCapacity} pcs.`,
            inputJson: toJsonValue(args),
            outputJson: toJsonValue(result),
            status: AgentStepStatus.SUCCESS,
          });
          functionResults.push({
            type: "function_result",
            name: toolName,
            call_id: callId,
            result: [{ type: "text", text: JSON.stringify(result) }],
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Gagal kueri konveksi";
          recordedSteps.push({
            phase: AgentPhase.PLANNING,
            toolName,
            reasoningNote: `Kueri konveksi gagal: ${message}`,
            inputJson: toJsonValue(args),
            outputJson: { error: message },
            status: AgentStepStatus.FAILED,
          });
          functionResults.push({
            type: "function_result",
            name: toolName,
            call_id: callId,
            result: [{ type: "text", text: JSON.stringify({ error: message }) }],
          });
        }
        continue;
      }

      if (toolName === "calculate_bom_and_split") {
        try {
          const result = await calculateBomAndSplitTool(args);
          lastBomResult = result;
          recordedSteps.push({
            phase: AgentPhase.PLANNING,
            toolName,
            reasoningNote: `Menghitung BOM ${result.totalMeters} meter (${result.materialName}), hemat grosir Rp${result.bulkSavingsIdr.toLocaleString("id-ID")}, dan memecah PO ke ${result.allocations.length} konveksi.`,
            inputJson: toJsonValue(args),
            outputJson: toJsonValue(result),
            status: AgentStepStatus.SUCCESS,
          });
          functionResults.push({
            type: "function_result",
            name: toolName,
            call_id: callId,
            result: [{ type: "text", text: JSON.stringify(result) }],
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Gagal menghitung BOM";
          recordedSteps.push({
            phase: AgentPhase.PLANNING,
            toolName,
            reasoningNote: `Perhitungan BOM/split gagal: ${message}`,
            inputJson: toJsonValue(args),
            outputJson: { error: message },
            status: AgentStepStatus.FAILED,
          });
          functionResults.push({
            type: "function_result",
            name: toolName,
            call_id: callId,
            result: [{ type: "text", text: JSON.stringify({ error: message }) }],
          });
        }
        continue;
      }

      if (toolName === "propose_production_plan") {
        if (!lastBomResult) {
          functionResults.push({
            type: "function_result",
            name: toolName,
            call_id: callId,
            result: [
              {
                type: "text",
                text: JSON.stringify({
                  error:
                    "Anda harus memanggil calculate_bom_and_split terlebih dahulu sebelum propose_production_plan.",
                }),
              },
            ],
          });
          continue;
        }

        const parsedResult = ProposeArgsFromModelSchema.safeParse(args);
        if (!parsedResult.success) {
          functionResults.push({
            type: "function_result",
            name: toolName,
            call_id: callId,
            result: [
              {
                type: "text",
                text: JSON.stringify({
                  error: `Argumen propose_production_plan belum lengkap: ${parsedResult.error.issues
                    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
                    .join("; ")}`,
                }),
              },
            ],
          });
          continue;
        }

        const parsed = parsedResult.data;

        // Bind deterministic server-side numbers so the LLM cannot drift on totals or unit costs.
        const createdOrder = await proposeProductionPlanTool(
          {
            brandName: input.brandName,
            promptText: input.promptText,
            garmentType: parsed.garmentType,
            style: parsed.style,
            color: parsed.color,
            materialSku: lastBomResult.materialSku,
            totalQty: lastBomResult.totalQty,
            deadlineDays: parsed.deadlineDays,
            maxBudgetIdr: parsed.maxBudgetIdr,
            qcChecklist: parsed.qcChecklist,
            allocations: lastBomResult.allocations.map((alloc) => ({
              workshopCode: alloc.workshopCode,
              allocatedQty: alloc.allocatedQty,
              unitCostIdr: alloc.unitCostIdr,
            })),
            estimatedTotalIdr: lastBomResult.estimatedTotalIdr,
            bulkSavingsIdr: lastBomResult.bulkSavingsIdr,
          },
          recordedSteps
        );

        return {
          order: createdOrder,
          bomSummary: lastBomResult,
        };
      }

      functionResults.push({
        type: "function_result",
        name: toolName,
        call_id: callId,
        result: [
          {
            type: "text",
            text: JSON.stringify({
              error: `Tool ${toolName} tidak tersedia pada fase planning.`,
            }),
          },
        ],
      });
    }

    turnInput = functionResults;
    previousInteractionId = interaction.id;
  }

  throw new DomainError(
    "Agen mencapai batas maksimum langkah perencanaan sebelum menghasilkan draf PO.",
    422
  );
}
