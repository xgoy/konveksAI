import {
  AgentPhase,
  AgentStepStatus,
  EscrowEntryStatus,
  EscrowEntryType,
  OrderAgentState,
  Prisma,
  QcAiVerdict,
  QcHumanDecision,
  SubPoStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  CalculateBomAndSplitInputSchema,
  DispatchPoInputSchema,
  FinalizeQcAndEscrowInputSchema,
  ProposeProductionPlanInputSchema,
  QueryWorkshopsInputSchema,
} from "@/lib/agent/tool-contracts";
import { sendExternalWebhook, type WebhookResult } from "@/lib/webhook";

export class DomainError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "DomainError";
    this.statusCode = statusCode;
  }
}

export interface RecordedStep {
  phase: AgentPhase;
  toolName: string;
  reasoningNote: string;
  inputJson: Prisma.InputJsonValue;
  outputJson: Prisma.InputJsonValue;
  status: AgentStepStatus;
}

export interface AllocationPlanItem {
  workshopId: string;
  workshopCode: string;
  workshopName: string;
  clusterCity: string;
  allocatedQty: number;
  sewingCostPerPcsIdr: number;
  materialCostPerPcsIdr: number;
  unitCostIdr: number;
  subtotalIdr: number;
  estimatedProductionDays: number;
  qcScore: number;
}

export interface BomAndSplitResult {
  materialSku: string;
  materialName: string;
  supplierName: string;
  leadTimeDays: number;
  totalQty: number;
  totalMeters: number;
  bulkQualified: boolean;
  retailMaterialTotalIdr: number;
  bulkMaterialTotalIdr: number;
  bulkSavingsIdr: number;
  materialCostPerPcsIdr: number;
  allocations: AllocationPlanItem[];
  estimatedTotalIdr: number;
  dpAmountIdr: number;
  finalAmountIdr: number;
  maxBudgetIdr: number;
  withinBudget: boolean;
  budgetDeltaIdr: number;
  estimatedMaxProductionDays: number;
  withinDeadline: boolean;
}

export async function queryWorkshopsTool(rawInput: unknown) {
  const input = QueryWorkshopsInputSchema.parse(rawInput);

  const workshops = await prisma.workshop.findMany({
    where: {
      specialty: input.specialty,
      isActive: true,
      qcScore: { gte: input.minQcScore },
      ...(input.clusterCity
        ? {
            clusterCity: {
              contains: input.clusterCity,
              mode: "insensitive",
            },
          }
        : {}),
      availableCapacityPcs: { gt: 0 },
    },
    orderBy: [
      { qcScore: "desc" },
      { onTimeRate: "desc" },
      { costPerPcsIdr: "asc" },
    ],
  });

  const combinedAvailableCapacity = workshops.reduce(
    (sum, item) => sum + item.availableCapacityPcs,
    0
  );

  return {
    matchedCount: workshops.length,
    combinedAvailableCapacity,
    canMeetQty: combinedAvailableCapacity >= input.requiredQty,
    workshops: workshops.map((w) => ({
      code: w.code,
      name: w.name,
      clusterCity: w.clusterCity,
      specialty: w.specialty,
      dailyCapacityPcs: w.dailyCapacityPcs,
      availableCapacityPcs: w.availableCapacityPcs,
      costPerPcsIdr: w.costPerPcsIdr,
      qcScore: w.qcScore,
      onTimeRate: w.onTimeRate,
    })),
  };
}

export async function calculateBomAndSplitTool(
  rawInput: unknown
): Promise<BomAndSplitResult> {
  const input = CalculateBomAndSplitInputSchema.parse(rawInput);

  const material = await prisma.material.findUnique({
    where: { sku: input.materialSku },
  });
  if (!material) {
    throw new DomainError(
      `Material dengan SKU ${input.materialSku} tidak ditemukan.`,
      404
    );
  }

  const workshops = await prisma.workshop.findMany({
    where: {
      code: { in: input.workshopCodes },
      isActive: true,
      availableCapacityPcs: { gt: 0 },
    },
    orderBy: [{ qcScore: "desc" }, { costPerPcsIdr: "asc" }],
  });

  if (workshops.length === 0) {
    throw new DomainError(
      "Tidak ada konveksi aktif yang cocok untuk kode workshop yang dipilih.",
      404
    );
  }

  // Reserve leadTimeDays + 2 days for material consolidation and final QC buffer.
  const effectiveProductionDays = Math.max(
    1,
    input.deadlineDays - material.leadTimeDays - 2
  );

  const totalMeters = Math.ceil(input.totalQty * material.metersPerPcs);
  const bulkQualified = totalMeters >= material.bulkMinQty;
  const appliedPricePerMeter = bulkQualified
    ? material.bulkPriceIdr
    : material.retailPriceIdr;

  const retailMaterialTotalIdr = Math.round(
    totalMeters * material.retailPriceIdr
  );
  const bulkMaterialTotalIdr = Math.round(totalMeters * appliedPricePerMeter);
  const bulkSavingsIdr = Math.max(
    0,
    retailMaterialTotalIdr - bulkMaterialTotalIdr
  );
  const materialCostPerPcsIdr = Math.round(
    material.metersPerPcs * appliedPricePerMeter
  );

  let remainingQty = input.totalQty;
  const allocations: AllocationPlanItem[] = [];

  for (const workshop of workshops) {
    if (remainingQty <= 0) break;

    const maxByDeadline = workshop.dailyCapacityPcs * effectiveProductionDays;
    const usableCapacity = Math.min(
      workshop.availableCapacityPcs,
      maxByDeadline
    );

    if (usableCapacity <= 0) continue;

    // Split across workshops so a single workshop never takes more than 55% when multiple are selected.
    const capShare =
      workshops.length > 1
        ? Math.ceil(input.totalQty * 0.55)
        : input.totalQty;
    const assigned = Math.min(remainingQty, usableCapacity, capShare);

    if (assigned <= 0) continue;

    const unitCostIdr = materialCostPerPcsIdr + workshop.costPerPcsIdr;
    allocations.push({
      workshopId: workshop.id,
      workshopCode: workshop.code,
      workshopName: workshop.name,
      clusterCity: workshop.clusterCity,
      allocatedQty: assigned,
      sewingCostPerPcsIdr: workshop.costPerPcsIdr,
      materialCostPerPcsIdr,
      unitCostIdr,
      subtotalIdr: unitCostIdr * assigned,
      estimatedProductionDays: Math.ceil(assigned / workshop.dailyCapacityPcs),
      qcScore: workshop.qcScore,
    });
    remainingQty -= assigned;
  }

  // Second pass fills any leftover units into remaining workshop capacity.
  if (remainingQty > 0) {
    for (const workshop of workshops) {
      if (remainingQty <= 0) break;
      const existing = allocations.find((a) => a.workshopId === workshop.id);
      const currentAssigned = existing?.allocatedQty ?? 0;
      const spare = workshop.availableCapacityPcs - currentAssigned;
      if (spare <= 0) continue;

      const extra = Math.min(remainingQty, spare);
      if (existing) {
        existing.allocatedQty += extra;
        existing.subtotalIdr = existing.unitCostIdr * existing.allocatedQty;
        existing.estimatedProductionDays = Math.ceil(
          existing.allocatedQty / workshop.dailyCapacityPcs
        );
      } else {
        const unitCostIdr = materialCostPerPcsIdr + workshop.costPerPcsIdr;
        allocations.push({
          workshopId: workshop.id,
          workshopCode: workshop.code,
          workshopName: workshop.name,
          clusterCity: workshop.clusterCity,
          allocatedQty: extra,
          sewingCostPerPcsIdr: workshop.costPerPcsIdr,
          materialCostPerPcsIdr,
          unitCostIdr,
          subtotalIdr: unitCostIdr * extra,
          estimatedProductionDays: Math.ceil(extra / workshop.dailyCapacityPcs),
          qcScore: workshop.qcScore,
        });
      }
      remainingQty -= extra;
    }
  }

  if (remainingQty > 0) {
    throw new DomainError(
      `Kapasitas gabungan konveksi terpilih kurang ${remainingQty} pcs dari target ${input.totalQty} pcs.`,
      422
    );
  }

  const estimatedTotalIdr = allocations.reduce(
    (sum, item) => sum + item.subtotalIdr,
    0
  );
  const dpAmountIdr = Math.round(estimatedTotalIdr * 0.5);
  const finalAmountIdr = estimatedTotalIdr - dpAmountIdr;
  const estimatedMaxProductionDays =
    Math.max(...allocations.map((a) => a.estimatedProductionDays)) +
    material.leadTimeDays;

  return {
    materialSku: material.sku,
    materialName: material.name,
    supplierName: material.supplierName,
    leadTimeDays: material.leadTimeDays,
    totalQty: input.totalQty,
    totalMeters,
    bulkQualified,
    retailMaterialTotalIdr,
    bulkMaterialTotalIdr,
    bulkSavingsIdr,
    materialCostPerPcsIdr,
    allocations,
    estimatedTotalIdr,
    dpAmountIdr,
    finalAmountIdr,
    maxBudgetIdr: input.maxBudgetIdr,
    withinBudget: estimatedTotalIdr <= input.maxBudgetIdr,
    budgetDeltaIdr: input.maxBudgetIdr - estimatedTotalIdr,
    estimatedMaxProductionDays,
    withinDeadline: estimatedMaxProductionDays <= input.deadlineDays,
  };
}

function generateOrderCode(): string {
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, "");
  return `ORD-${stamp}-${suffix}`;
}

export async function proposeProductionPlanTool(
  rawInput: unknown,
  priorSteps: RecordedStep[]
) {
  const input = ProposeProductionPlanInputSchema.parse(rawInput);

  const workshopCodes = input.allocations.map((a) => a.workshopCode);
  const workshops = await prisma.workshop.findMany({
    where: { code: { in: workshopCodes } },
  });
  const workshopByCode = new Map(workshops.map((w) => [w.code, w]));

  for (const alloc of input.allocations) {
    if (!workshopByCode.has(alloc.workshopCode)) {
      throw new DomainError(
        `Kode konveksi ${alloc.workshopCode} tidak valid.`,
        400
      );
    }
  }

  const orderCode = generateOrderCode();
  const targetDueDate = new Date(
    Date.now() + Math.max(1, input.deadlineDays - 1) * 24 * 60 * 60 * 1000
  );

  const pauseStep: RecordedStep = {
    phase: AgentPhase.PLANNING,
    toolName: "propose_production_plan",
    reasoningNote: `Draf ${input.allocations.length} Sub-PO dengan estimasi Rp${input.estimatedTotalIdr.toLocaleString("id-ID")} siap. Eksekusi dijeda di Approval Gate 1 menunggu otorisasi manusia.`,
    inputJson: {
      orderCode,
      totalQty: input.totalQty,
      subPoCount: input.allocations.length,
    },
    outputJson: {
      orderCode,
      agentState: OrderAgentState.WAITING_PO_APPROVAL,
      requiresHumanApproval: true,
    },
    status: AgentStepStatus.PAUSED_FOR_HUMAN,
  };

  const allSteps = [...priorSteps, pauseStep];

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        orderCode,
        brandName: input.brandName,
        promptText: input.promptText,
        productSpecJson: {
          garmentType: input.garmentType,
          style: input.style,
          color: input.color,
          materialSku: input.materialSku,
          qcChecklist: input.qcChecklist,
        },
        totalQty: input.totalQty,
        deadlineDays: input.deadlineDays,
        maxBudgetIdr: input.maxBudgetIdr,
        estimatedTotalIdr: input.estimatedTotalIdr,
        bulkSavingsIdr: input.bulkSavingsIdr,
        agentState: OrderAgentState.WAITING_PO_APPROVAL,
        subPos: {
          create: input.allocations.map((alloc, index) => {
            const workshop = workshopByCode.get(alloc.workshopCode)!;
            const suffix = String.fromCharCode(65 + index);
            return {
              workshopId: workshop.id,
              poNumber: `${orderCode.replace("ORD-", "PO-")}-${suffix}`,
              allocatedQty: alloc.allocatedQty,
              unitCostIdr: alloc.unitCostIdr,
              subtotalIdr: alloc.allocatedQty * alloc.unitCostIdr,
              targetDueDate,
              status: SubPoStatus.DRAFT,
            };
          }),
        },
        agentSteps: {
          create: allSteps.map((step, index) => ({
            stepOrder: index + 1,
            phase: step.phase,
            toolName: step.toolName,
            reasoningNote: step.reasoningNote,
            inputJson: step.inputJson,
            outputJson: step.outputJson,
            status: step.status,
          })),
        },
      },
      include: {
        subPos: { include: { workshop: true, qcReports: true } },
        escrowEntries: { orderBy: { createdAt: "asc" } },
        agentSteps: { orderBy: { stepOrder: "asc" } },
      },
    });

    return order;
  });
}

export async function dispatchPoAndLockEscrowTool(rawInput: unknown) {
  const input = DispatchPoInputSchema.parse(rawInput);

  const existing = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: {
      subPos: { include: { workshop: true } },
      agentSteps: { orderBy: { stepOrder: "desc" }, take: 1 },
    },
  });

  if (!existing) {
    throw new DomainError("Order tidak ditemukan.", 404);
  }
  if (existing.agentState !== OrderAgentState.WAITING_PO_APPROVAL) {
    throw new DomainError(
      `Order ${existing.orderCode} berada pada status ${existing.agentState}, tidak menunggu persetujuan PO (Gate 1).`,
      409
    );
  }

  const adjustments = new Map(
    (input.adjustedAllocations ?? []).map((item) => [
      item.subPoId,
      item.allocatedQty,
    ])
  );

  const nextSubPos = existing.subPos.map((subPo) => {
    const qty = adjustments.get(subPo.id) ?? subPo.allocatedQty;
    if (qty > subPo.workshop.availableCapacityPcs) {
      throw new DomainError(
        `Alokasi ${qty} pcs melebihi kapasitas tersedia ${subPo.workshop.name} (${subPo.workshop.availableCapacityPcs} pcs).`,
        422
      );
    }
    return {
      subPo,
      allocatedQty: qty,
      subtotalIdr: qty * subPo.unitCostIdr,
    };
  });

  const finalTotalQty = nextSubPos.reduce(
    (sum, item) => sum + item.allocatedQty,
    0
  );
  const finalTotalIdr = nextSubPos.reduce(
    (sum, item) => sum + item.subtotalIdr,
    0
  );
  const dpMaterialIdr = Math.round(finalTotalIdr * 0.5);

  const webhookResult: WebhookResult = await sendExternalWebhook({
    event: "PO_DISPATCHED",
    title: `PO Disetujui & Dikirim ke ${nextSubPos.length} Konveksi`,
    orderCode: existing.orderCode,
    summary: `Disetujui oleh ${input.approvedBy} untuk ${existing.brandName}. Dana escrow terkunci dan DP bahan 50% dicairkan.`,
    details: {
      TotalQty: `${finalTotalQty} pcs`,
      TotalKontrak: `Rp${finalTotalIdr.toLocaleString("id-ID")}`,
      EscrowDP50: `Rp${dpMaterialIdr.toLocaleString("id-ID")}`,
      Konveksi: nextSubPos
        .map((s) => `${s.subPo.workshop.code} (${s.allocatedQty} pcs)`)
        .join(", "),
    },
  });

  const sentAt = new Date();
  const nextStepOrder = (existing.agentSteps[0]?.stepOrder ?? 0) + 1;

  const updatedOrder = await prisma.$transaction(async (tx) => {
    for (const item of nextSubPos) {
      await tx.subPo.update({
        where: { id: item.subPo.id },
        data: {
          allocatedQty: item.allocatedQty,
          subtotalIdr: item.subtotalIdr,
          status: SubPoStatus.DISPATCHED,
          webhookSentAt: sentAt,
        },
      });

      await tx.workshop.update({
        where: { id: item.subPo.workshopId },
        data: {
          availableCapacityPcs: Math.max(
            0,
            item.subPo.workshop.availableCapacityPcs - item.allocatedQty
          ),
        },
      });
    }

    await tx.escrowLedger.createMany({
      data: [
        {
          orderId: existing.id,
          entryType: EscrowEntryType.LOCK_FUNDS,
          amountIdr: finalTotalIdr,
          status: EscrowEntryStatus.LOCKED,
          approvedBy: input.approvedBy,
          note: `Dana produksi penuh dikunci setelah otorisasi Gate 1 (${finalTotalQty} pcs).`,
        },
        {
          orderId: existing.id,
          entryType: EscrowEntryType.RELEASE_DP_MATERIAL,
          amountIdr: dpMaterialIdr,
          status: EscrowEntryStatus.RELEASED,
          approvedBy: input.approvedBy,
          note: "Pencairan termin 1 (50%) untuk konsolidasi pembelian bahan baku grosir dan pemotongan.",
        },
      ],
    });

    await tx.agentStep.create({
      data: {
        orderId: existing.id,
        stepOrder: nextStepOrder,
        phase: AgentPhase.DISPATCH,
        toolName: "dispatch_po_and_lock_escrow",
        reasoningNote: `Persetujuan Gate 1 diterima dari ${input.approvedBy}. ${nextSubPos.length} Sub-PO resmi dikirim, kapasitas konveksi diperbarui, dan escrow termin 1 dicairkan.`,
        inputJson: {
          orderId: existing.id,
          approvedBy: input.approvedBy,
          humanAdjustedCount: adjustments.size,
        },
        outputJson: {
          dispatchedPoNumbers: nextSubPos.map((s) => s.subPo.poNumber),
          totalContractIdr: finalTotalIdr,
          dpReleasedIdr: dpMaterialIdr,
          webhook: {
            channel: webhookResult.channel,
            delivered: webhookResult.delivered,
            statusCode: webhookResult.statusCode,
          },
        },
        status: AgentStepStatus.SUCCESS,
      },
    });

    return tx.order.update({
      where: { id: existing.id },
      data: {
        totalQty: finalTotalQty,
        estimatedTotalIdr: finalTotalIdr,
        agentState: OrderAgentState.IN_PRODUCTION,
      },
      include: {
        subPos: {
          include: { workshop: true, qcReports: { orderBy: { createdAt: "desc" } } },
          orderBy: { poNumber: "asc" },
        },
        escrowEntries: { orderBy: { createdAt: "asc" } },
        agentSteps: { orderBy: { stepOrder: "asc" } },
      },
    });
  });

  return { order: updatedOrder, webhook: webhookResult };
}

export interface VisionQcPayload {
  aiVerdict: QcAiVerdict;
  aiConfidence: number;
  aiChecklistJson: Prisma.InputJsonValue;
  aiSummary: string;
}

export async function recordQcInspectionResult(params: {
  subPoId: string;
  imageUrl: string;
  visionResult: VisionQcPayload;
}) {
  const subPo = await prisma.subPo.findUnique({
    where: { id: params.subPoId },
    include: {
      workshop: true,
      order: {
        include: {
          agentSteps: { orderBy: { stepOrder: "desc" }, take: 1 },
        },
      },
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

  const nextStepOrder = (subPo.order.agentSteps[0]?.stepOrder ?? 0) + 1;

  return prisma.$transaction(async (tx) => {
    const qcReport = await tx.qcReport.create({
      data: {
        subPoId: subPo.id,
        imageUrl: params.imageUrl,
        aiVerdict: params.visionResult.aiVerdict,
        aiConfidence: params.visionResult.aiConfidence,
        aiChecklistJson: params.visionResult.aiChecklistJson,
        aiSummary: params.visionResult.aiSummary,
        humanDecision: QcHumanDecision.PENDING,
      },
    });

    await tx.subPo.update({
      where: { id: subPo.id },
      data: { status: SubPoStatus.SUBMITTED_FOR_QC },
    });

    await tx.agentStep.create({
      data: {
        orderId: subPo.orderId,
        stepOrder: nextStepOrder,
        phase: AgentPhase.QC_INSPECTION,
        toolName: "inspect_qc_image",
        reasoningNote: `Vision AI menyelesaikan inspeksi ${subPo.poNumber} (${subPo.workshop.name}) dengan rekomendasi ${params.visionResult.aiVerdict} (${params.visionResult.aiConfidence}%). Menunggu validasi manusia di Gate 2.`,
        inputJson: {
          subPoId: subPo.id,
          poNumber: subPo.poNumber,
          imageRef: params.imageUrl.startsWith("data:")
            ? "uploaded_data_url"
            : params.imageUrl,
        },
        outputJson: {
          qcReportId: qcReport.id,
          aiVerdict: params.visionResult.aiVerdict,
          aiConfidence: params.visionResult.aiConfidence,
          requiresHumanApproval: true,
        },
        status: AgentStepStatus.PAUSED_FOR_HUMAN,
      },
    });

    const updatedOrder = await tx.order.update({
      where: { id: subPo.orderId },
      data: { agentState: OrderAgentState.WAITING_QC_APPROVAL },
      include: {
        subPos: {
          include: { workshop: true, qcReports: { orderBy: { createdAt: "desc" } } },
          orderBy: { poNumber: "asc" },
        },
        escrowEntries: { orderBy: { createdAt: "asc" } },
        agentSteps: { orderBy: { stepOrder: "asc" } },
      },
    });

    return { qcReport, order: updatedOrder };
  });
}

export async function finalizeQcAndEscrowTool(rawInput: unknown) {
  const input = FinalizeQcAndEscrowInputSchema.parse(rawInput);

  const qcReport = await prisma.qcReport.findUnique({
    where: { id: input.qcReportId },
    include: {
      subPo: {
        include: {
          workshop: true,
          order: {
            include: {
              subPos: { include: { qcReports: true } },
              agentSteps: { orderBy: { stepOrder: "desc" }, take: 1 },
            },
          },
        },
      },
    },
  });

  if (!qcReport) {
    throw new DomainError("Laporan QC tidak ditemukan.", 404);
  }
  if (qcReport.humanDecision !== QcHumanDecision.PENDING) {
    throw new DomainError(
      `Laporan QC ini sudah diputuskan (${qcReport.humanDecision}).`,
      409
    );
  }

  const subPo = qcReport.subPo;
  const order = subPo.order;
  const finalMilestoneIdr = subPo.subtotalIdr - Math.round(subPo.subtotalIdr * 0.5);
  const isApproved = input.humanDecision === "APPROVED";

  const webhookResult = await sendExternalWebhook({
    event: isApproved ? "ESCROW_RELEASED" : "REWORK_REQUESTED",
    title: isApproved
      ? `QC Lulus & Pelunasan Escrow ${subPo.poNumber}`
      : `Permintaan Revisi (Rework) ${subPo.poNumber}`,
    orderCode: order.orderCode,
    summary: isApproved
      ? `PIC ${input.approvedBy} menyetujui hasil QC ${subPo.workshop.name}. Pelunasan 50% dicairkan.`
      : `PIC ${input.approvedBy} menahan pelunasan ${subPo.workshop.name} untuk perbaikan kualitas.`,
    details: {
      SubPO: subPo.poNumber,
      Konveksi: subPo.workshop.name,
      NominalTermin2: `Rp${finalMilestoneIdr.toLocaleString("id-ID")}`,
      Catatan: input.humanNotes?.trim() || (isApproved ? "Sesuai spesifikasi" : "Perbaiki temuan QC"),
    },
  });

  const nextStepOrder = (order.agentSteps[0]?.stepOrder ?? 0) + 1;

  const result = await prisma.$transaction(async (tx) => {
    const decidedReport = await tx.qcReport.update({
      where: { id: qcReport.id },
      data: {
        humanDecision: isApproved
          ? QcHumanDecision.APPROVED
          : QcHumanDecision.REJECTED_REWORK,
        humanNotes: input.humanNotes?.trim() || null,
        decidedAt: new Date(),
      },
    });

    await tx.subPo.update({
      where: { id: subPo.id },
      data: {
        status: isApproved ? SubPoStatus.APPROVED : SubPoStatus.REWORK_REQUIRED,
      },
    });

    await tx.workshop.update({
      where: { id: subPo.workshopId },
      data: {
        qcScore: isApproved
          ? Math.min(100, subPo.workshop.qcScore + 1)
          : Math.max(50, subPo.workshop.qcScore - 2),
      },
    });

    await tx.escrowLedger.create({
      data: {
        orderId: order.id,
        subPoId: subPo.id,
        entryType: isApproved
          ? EscrowEntryType.RELEASE_FINAL_QC
          : EscrowEntryType.HOLD_REWORK,
        amountIdr: finalMilestoneIdr,
        status: isApproved
          ? EscrowEntryStatus.RELEASED
          : EscrowEntryStatus.HELD,
        approvedBy: input.approvedBy,
        note: isApproved
          ? `Pelunasan termin 2 (50%) ${subPo.poNumber} setelah validasi QC Gate 2.`
          : `Dana termin 2 ${subPo.poNumber} ditahan sementara menunggu rework (${input.humanNotes?.trim() || "cacat QC"}).`,
      },
    });

    const refreshedSubPos = await tx.subPo.findMany({
      where: { orderId: order.id },
      include: { qcReports: true },
    });

    const allApproved = refreshedSubPos.every(
      (item) => item.status === SubPoStatus.APPROVED
    );
    const anyPendingQc = refreshedSubPos.some((item) =>
      item.qcReports.some((rep) => rep.humanDecision === QcHumanDecision.PENDING)
    );

    const nextOrderState = allApproved
      ? OrderAgentState.COMPLETED
      : anyPendingQc
        ? OrderAgentState.WAITING_QC_APPROVAL
        : OrderAgentState.IN_PRODUCTION;

    await tx.agentStep.create({
      data: {
        orderId: order.id,
        stepOrder: nextStepOrder,
        phase: AgentPhase.SETTLEMENT,
        toolName: "finalize_qc_and_escrow",
        reasoningNote: isApproved
          ? `Validasi Gate 2 disetujui oleh ${input.approvedBy}. Termin 2 Rp${finalMilestoneIdr.toLocaleString("id-ID")} dicairkan dan skor QC ${subPo.workshop.code} dinaikkan.`
          : `Validasi Gate 2 meminta rework oleh ${input.approvedBy}. Dana termin 2 ditahan dan instruksi perbaikan dikirim ke ${subPo.workshop.code}.`,
        inputJson: {
          qcReportId: qcReport.id,
          poNumber: subPo.poNumber,
          humanDecision: input.humanDecision,
          approvedBy: input.approvedBy,
        },
        outputJson: {
          subPoStatus: isApproved ? SubPoStatus.APPROVED : SubPoStatus.REWORK_REQUIRED,
          escrowEntryType: isApproved
            ? EscrowEntryType.RELEASE_FINAL_QC
            : EscrowEntryType.HOLD_REWORK,
          amountIdr: finalMilestoneIdr,
          nextOrderState,
          webhook: {
            channel: webhookResult.channel,
            delivered: webhookResult.delivered,
          },
        },
        status: AgentStepStatus.SUCCESS,
      },
    });

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: { agentState: nextOrderState },
      include: {
        subPos: {
          include: { workshop: true, qcReports: { orderBy: { createdAt: "desc" } } },
          orderBy: { poNumber: "asc" },
        },
        escrowEntries: { orderBy: { createdAt: "asc" } },
        agentSteps: { orderBy: { stepOrder: "asc" } },
      },
    });

    return { qcReport: decidedReport, order: updatedOrder, webhook: webhookResult };
  });

  return result;
}
