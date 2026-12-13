import { z } from "zod";

export const SpecialtySchema = z.enum(["KEMEJA", "KAOS", "JAKET", "CELANA"]);

const CoercedPositiveInt = z.coerce
  .number()
  .finite()
  .transform((value) => Math.round(value))
  .refine((value) => value > 0, "Harus bilangan bulat positif.");

const CoercedScoreInt = z.coerce
  .number()
  .finite()
  .transform((value) => Math.round(value))
  .refine((value) => value >= 0 && value <= 100, "Skor harus 0 sampai 100.");

export const QueryWorkshopsInputSchema = z.object({
  specialty: SpecialtySchema,
  minQcScore: CoercedScoreInt.default(85),
  clusterCity: z.string().trim().optional(),
  requiredQty: CoercedPositiveInt,
});

export const CalculateBomAndSplitInputSchema = z.object({
  materialSku: z.string().trim().min(1),
  totalQty: CoercedPositiveInt,
  deadlineDays: CoercedPositiveInt,
  maxBudgetIdr: CoercedPositiveInt,
  workshopCodes: z.array(z.string().trim().min(1)).min(1),
});

export const ProposeProductionPlanInputSchema = z.object({
  brandName: z.string().min(1),
  promptText: z.string().min(1),
  garmentType: SpecialtySchema,
  style: z.string().min(1),
  color: z.string().min(1),
  materialSku: z.string().min(1),
  totalQty: z.number().int().positive(),
  deadlineDays: z.number().int().positive(),
  maxBudgetIdr: z.number().int().positive(),
  qcChecklist: z.array(z.string().min(1)).min(1),
  allocations: z
    .array(
      z.object({
        workshopCode: z.string().min(1),
        allocatedQty: z.number().int().positive(),
        unitCostIdr: z.number().int().positive(),
      })
    )
    .min(1),
  estimatedTotalIdr: z.number().int().positive(),
  bulkSavingsIdr: z.number().int().nonnegative(),
});

export const DispatchPoInputSchema = z.object({
  orderId: z.string().min(1),
  approvedBy: z.string().min(1),
  adjustedAllocations: z
    .array(
      z.object({
        subPoId: z.string().min(1),
        allocatedQty: z.number().int().positive(),
      })
    )
    .optional(),
});

export const InspectQcImageInputSchema = z.object({
  subPoId: z.string().min(1),
  imageUrl: z.string().min(1),
});

export const FinalizeQcAndEscrowInputSchema = z.object({
  qcReportId: z.string().min(1),
  humanDecision: z.enum(["APPROVED", "REJECTED_REWORK"]),
  approvedBy: z.string().min(1),
  humanNotes: z.string().optional(),
});

// Tool declarations exposed to Gemini Interactions API during the planning phase.
// State-mutating dispatch and escrow tools stay locked behind explicit HITL endpoints.
export const PLANNING_INTERACTION_TOOLS = [
  {
    type: "function" as const,
    name: "query_workshops",
    description:
      "Search active garment workshops by specialty, minimum QC score, and optional cluster city.",
    parameters: {
      type: "object",
      properties: {
        specialty: {
          type: "string",
          enum: ["KEMEJA", "KAOS", "JAKET", "CELANA"],
        },
        minQcScore: { type: "integer" },
        clusterCity: { type: "string" },
        requiredQty: { type: "integer" },
      },
      required: ["specialty", "requiredQty"],
    },
  },
  {
    type: "function" as const,
    name: "calculate_bom_and_split",
    description:
      "Deterministically compute fabric BOM, bulk group-buying savings, and split PO quantities across selected workshops.",
    parameters: {
      type: "object",
      properties: {
        materialSku: { type: "string" },
        totalQty: { type: "integer" },
        deadlineDays: { type: "integer" },
        maxBudgetIdr: { type: "integer" },
        workshopCodes: {
          type: "array",
          items: { type: "string" },
        },
      },
      required: [
        "materialSku",
        "totalQty",
        "deadlineDays",
        "maxBudgetIdr",
        "workshopCodes",
      ],
    },
  },
  {
    type: "function" as const,
    name: "propose_production_plan",
    description:
      "Persist draft order and split Sub-POs, then pause execution at Human Approval Gate 1 (WAITING_PO_APPROVAL).",
    parameters: {
      type: "object",
      properties: {
        brandName: { type: "string" },
        promptText: { type: "string" },
        garmentType: {
          type: "string",
          enum: ["KEMEJA", "KAOS", "JAKET", "CELANA"],
        },
        style: { type: "string" },
        color: { type: "string" },
        materialSku: { type: "string" },
        totalQty: { type: "integer" },
        deadlineDays: { type: "integer" },
        maxBudgetIdr: { type: "integer" },
        qcChecklist: {
          type: "array",
          items: { type: "string" },
        },
        estimatedTotalIdr: { type: "integer" },
        bulkSavingsIdr: { type: "integer" },
      },
      required: [
        "brandName",
        "promptText",
        "garmentType",
        "style",
        "color",
        "materialSku",
        "totalQty",
        "deadlineDays",
        "maxBudgetIdr",
        "qcChecklist",
        "estimatedTotalIdr",
        "bulkSavingsIdr",
      ],
    },
  },
];

export const PLANNING_TOOL_NAMES = PLANNING_INTERACTION_TOOLS.map(
  (tool) => tool.name
);

export type QueryWorkshopsInput = z.infer<typeof QueryWorkshopsInputSchema>;
export type CalculateBomAndSplitInput = z.infer<
  typeof CalculateBomAndSplitInputSchema
>;
export type ProposeProductionPlanInput = z.infer<
  typeof ProposeProductionPlanInputSchema
>;
export type DispatchPoInput = z.infer<typeof DispatchPoInputSchema>;
export type InspectQcImageInput = z.infer<typeof InspectQcImageInputSchema>;
export type FinalizeQcAndEscrowInput = z.infer<
  typeof FinalizeQcAndEscrowInputSchema
>;
