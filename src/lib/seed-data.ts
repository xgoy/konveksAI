import {
  AgentPhase,
  AgentStepStatus,
  OrderAgentState,
  PrismaClient,
  SubPoStatus,
  WorkshopSpecialty,
} from "@/generated/prisma/client";

// Synthetic demo fixtures compliant with competition data privacy rules.
export const SYNTHETIC_WORKSHOPS = [
  {
    code: "WS-BDG-01",
    name: "Konveksi Parahyangan Rapi",
    clusterCity: "Bandung",
    specialty: WorkshopSpecialty.KEMEJA,
    dailyCapacityPcs: 60,
    availableCapacityPcs: 650,
    costPerPcsIdr: 36000,
    qcScore: 95,
    onTimeRate: 96,
    contactHandle: "@sim_parahyangan_rapi",
    isActive: true,
  },
  {
    code: "WS-BDG-02",
    name: "Sentra Jahit Cihampelas Karya",
    clusterCity: "Bandung",
    specialty: WorkshopSpecialty.KEMEJA,
    dailyCapacityPcs: 45,
    availableCapacityPcs: 500,
    costPerPcsIdr: 34500,
    qcScore: 92,
    onTimeRate: 93,
    contactHandle: "@sim_cihampelas_karya",
    isActive: true,
  },
  {
    code: "WS-SLO-01",
    name: "Atelier Benang Bengawan",
    clusterCity: "Solo",
    specialty: WorkshopSpecialty.KEMEJA,
    dailyCapacityPcs: 40,
    availableCapacityPcs: 420,
    costPerPcsIdr: 33000,
    qcScore: 91,
    onTimeRate: 94,
    contactHandle: "@sim_benang_bengawan",
    isActive: true,
  },
  {
    code: "WS-PKL-01",
    name: "Garmen Pesisir Mandiri",
    clusterCity: "Pekalongan",
    specialty: WorkshopSpecialty.KEMEJA,
    dailyCapacityPcs: 35,
    availableCapacityPcs: 380,
    costPerPcsIdr: 31500,
    qcScore: 87,
    onTimeRate: 89,
    contactHandle: "@sim_pesisir_mandiri",
    isActive: true,
  },
  {
    code: "WS-BDG-03",
    name: "Konveksi Kaos Soreang Prima",
    clusterCity: "Bandung",
    specialty: WorkshopSpecialty.KAOS,
    dailyCapacityPcs: 140,
    availableCapacityPcs: 1800,
    costPerPcsIdr: 18500,
    qcScore: 94,
    onTimeRate: 95,
    contactHandle: "@sim_soreang_prima",
    isActive: true,
  },
  {
    code: "WS-BDG-04",
    name: "Unit Produksi Kopo Sandang",
    clusterCity: "Bandung",
    specialty: WorkshopSpecialty.KAOS,
    dailyCapacityPcs: 110,
    availableCapacityPcs: 1400,
    costPerPcsIdr: 17500,
    qcScore: 90,
    onTimeRate: 92,
    contactHandle: "@sim_kopo_sandang",
    isActive: true,
  },
  {
    code: "WS-SLO-02",
    name: "Klaster Kaos Laweyan Lestari",
    clusterCity: "Solo",
    specialty: WorkshopSpecialty.KAOS,
    dailyCapacityPcs: 95,
    availableCapacityPcs: 1100,
    costPerPcsIdr: 16800,
    qcScore: 89,
    onTimeRate: 91,
    contactHandle: "@sim_laweyan_lestari",
    isActive: true,
  },
  {
    code: "WS-BDG-05",
    name: "Workshop Outerwear Lembang",
    clusterCity: "Bandung",
    specialty: WorkshopSpecialty.JAKET,
    dailyCapacityPcs: 30,
    availableCapacityPcs: 340,
    costPerPcsIdr: 58000,
    qcScore: 96,
    onTimeRate: 95,
    contactHandle: "@sim_outerwear_lembang",
    isActive: true,
  },
  {
    code: "WS-SLO-03",
    name: "Rumah Jaket Kartasura",
    clusterCity: "Solo",
    specialty: WorkshopSpecialty.JAKET,
    dailyCapacityPcs: 28,
    availableCapacityPcs: 300,
    costPerPcsIdr: 54000,
    qcScore: 91,
    onTimeRate: 90,
    contactHandle: "@sim_jaket_kartasura",
    isActive: true,
  },
  {
    code: "WS-BDG-06",
    name: "Konveksi Denim & Chino Cimahi",
    clusterCity: "Bandung",
    specialty: WorkshopSpecialty.CELANA,
    dailyCapacityPcs: 55,
    availableCapacityPcs: 600,
    costPerPcsIdr: 42000,
    qcScore: 93,
    onTimeRate: 94,
    contactHandle: "@sim_chino_cimahi",
    isActive: true,
  },
  {
    code: "WS-PKL-02",
    name: "Sentra Celana Wiradesa",
    clusterCity: "Pekalongan",
    specialty: WorkshopSpecialty.CELANA,
    dailyCapacityPcs: 50,
    availableCapacityPcs: 520,
    costPerPcsIdr: 39000,
    qcScore: 88,
    onTimeRate: 90,
    contactHandle: "@sim_celana_wiradesa",
    isActive: true,
  },
  {
    code: "WS-SLO-04",
    name: "Konveksi Sukoharjo Presisi",
    clusterCity: "Solo",
    specialty: WorkshopSpecialty.KEMEJA,
    dailyCapacityPcs: 50,
    availableCapacityPcs: 120,
    costPerPcsIdr: 35000,
    qcScore: 85,
    onTimeRate: 86,
    contactHandle: "@sim_sukoharjo_presisi",
    isActive: false,
  },
] as const;

export const SYNTHETIC_MATERIALS = [
  {
    sku: "MAT-LINEN-SAGE",
    name: "Linen Rami Premium (Sage Green)",
    category: WorkshopSpecialty.KEMEJA,
    unit: "meter",
    metersPerPcs: 1.8,
    retailPriceIdr: 38000,
    bulkPriceIdr: 31000,
    bulkMinQty: 500,
    supplierName: "PT Tekstil Nusantara (Sintetis)",
    leadTimeDays: 2,
  },
  {
    sku: "MAT-OXFORD-WHT",
    name: "Katun Oxford 40s (Off-White)",
    category: WorkshopSpecialty.KEMEJA,
    unit: "meter",
    metersPerPcs: 1.75,
    retailPriceIdr: 34000,
    bulkPriceIdr: 28000,
    bulkMinQty: 500,
    supplierName: "CV Sumber Kain Bandung (Sintetis)",
    leadTimeDays: 2,
  },
  {
    sku: "MAT-COMBED-24S",
    name: "Cotton Combed 24s Reaktif",
    category: WorkshopSpecialty.KAOS,
    unit: "meter",
    metersPerPcs: 1.25,
    retailPriceIdr: 27000,
    bulkPriceIdr: 22000,
    bulkMinQty: 600,
    supplierName: "PT Rajut Priangan (Sintetis)",
    leadTimeDays: 1,
  },
  {
    sku: "MAT-FLEECE-330",
    name: "Cotton Fleece Heavyweight 330gsm",
    category: WorkshopSpecialty.JAKET,
    unit: "meter",
    metersPerPcs: 2.1,
    retailPriceIdr: 52000,
    bulkPriceIdr: 43500,
    bulkMinQty: 400,
    supplierName: "PT Rajut Priangan (Sintetis)",
    leadTimeDays: 3,
  },
  {
    sku: "MAT-TASLAN-WP",
    name: "Taslan Waterproof Ripstop",
    category: WorkshopSpecialty.JAKET,
    unit: "meter",
    metersPerPcs: 2.0,
    retailPriceIdr: 46000,
    bulkPriceIdr: 38500,
    bulkMinQty: 400,
    supplierName: "PT Tekstil Nusantara (Sintetis)",
    leadTimeDays: 3,
  },
  {
    sku: "MAT-TWILL-CHINO",
    name: "Cotton Twill Stretch 10oz",
    category: WorkshopSpecialty.CELANA,
    unit: "meter",
    metersPerPcs: 1.6,
    retailPriceIdr: 44000,
    bulkPriceIdr: 36500,
    bulkMinQty: 500,
    supplierName: "CV Sumber Kain Bandung (Sintetis)",
    leadTimeDays: 2,
  },
] as const;

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  const workshopMap = new Map<string, string>();

  for (const workshop of SYNTHETIC_WORKSHOPS) {
    const record = await prisma.workshop.upsert({
      where: { code: workshop.code },
      update: { ...workshop },
      create: { ...workshop },
    });
    workshopMap.set(record.code, record.id);
  }

  for (const material of SYNTHETIC_MATERIALS) {
    await prisma.material.upsert({
      where: { sku: material.sku },
      update: { ...material },
      create: { ...material },
    });
  }

  const demoOrderCode = "ORD-DEMO-2026-001";
  const existingDemo = await prisma.order.findUnique({
    where: { orderCode: demoOrderCode },
  });

  if (!existingDemo) {
    const dueDate = new Date(Date.now() + 16 * 24 * 60 * 60 * 1000);
    const bdg1 = workshopMap.get("WS-BDG-01")!;
    const bdg2 = workshopMap.get("WS-BDG-02")!;
    const slo1 = workshopMap.get("WS-SLO-01")!;

    await prisma.order.create({
      data: {
        orderCode: demoOrderCode,
        brandName: "Sora Wear Lokal (Demo)",
        promptText:
          "Produksi 1.200 kemeja linen oversized warna sage green, deadline 18 hari, budget maksimal Rp115.000.000.",
        productSpecJson: {
          garmentType: "KEMEJA",
          style: "Oversized Linen Shirt",
          color: "Sage Green",
          materialSku: "MAT-LINEN-SAGE",
          qcChecklist: [
            "Keseragaman warna sage green sesuai swatch",
            "Kerapihan jahitan kerah dan kancing",
            "Bebas noda minyak mesin atau benang lepas",
            "Label ukuran dan perawatan terpasang lurus",
          ],
        },
        totalQty: 1200,
        deadlineDays: 18,
        maxBudgetIdr: 115000000,
        estimatedTotalIdr: 108660000,
        bulkSavingsIdr: 15120000,
        agentState: OrderAgentState.WAITING_PO_APPROVAL,
        subPos: {
          create: [
            {
              workshopId: bdg1,
              poNumber: "PO-2026-001-A",
              allocatedQty: 500,
              unitCostIdr: 91800,
              subtotalIdr: 45900000,
              targetDueDate: dueDate,
              status: SubPoStatus.DRAFT,
            },
            {
              workshopId: bdg2,
              poNumber: "PO-2026-001-B",
              allocatedQty: 400,
              unitCostIdr: 90300,
              subtotalIdr: 36120000,
              targetDueDate: dueDate,
              status: SubPoStatus.DRAFT,
            },
            {
              workshopId: slo1,
              poNumber: "PO-2026-001-C",
              allocatedQty: 300,
              unitCostIdr: 88800,
              subtotalIdr: 26640000,
              targetDueDate: dueDate,
              status: SubPoStatus.DRAFT,
            },
          ],
        },
        agentSteps: {
          create: [
            {
              stepOrder: 1,
              phase: AgentPhase.PLANNING,
              toolName: "query_workshops",
              reasoningNote:
                "Mencari konveksi aktif spesialis KEMEJA dengan skor QC >= 90 untuk memenuhi target 1.200 pcs dalam 18 hari.",
              inputJson: { specialty: "KEMEJA", minQcScore: 90, requiredQty: 1200 },
              outputJson: {
                matchedCount: 3,
                workshops: ["WS-BDG-01", "WS-BDG-02", "WS-SLO-01"],
                combinedAvailableCapacity: 1570,
              },
              status: AgentStepStatus.SUCCESS,
            },
            {
              stepOrder: 2,
              phase: AgentPhase.PLANNING,
              toolName: "calculate_bom_and_split",
              reasoningNote:
                "Menghitung kebutuhan kain 2.160 meter dengan skema group buying (hemat Rp15.120.000 dibanding eceran) dan memecah PO ke 3 konveksi.",
              inputJson: {
                materialSku: "MAT-LINEN-SAGE",
                totalQty: 1200,
                deadlineDays: 18,
              },
              outputJson: {
                totalMeters: 2160,
                bulkSavingsIdr: 15120000,
                estimatedTotalIdr: 108660000,
                withinBudget: true,
              },
              status: AgentStepStatus.SUCCESS,
            },
            {
              stepOrder: 3,
              phase: AgentPhase.PLANNING,
              toolName: "propose_production_plan",
              reasoningNote:
                "Draf 3 Sub-PO dan rencana escrow siap. Eksekusi dijeda di Approval Gate 1 menunggu otorisasi manusia sebelum PO dikirim.",
              inputJson: { orderCode: demoOrderCode, subPoCount: 3 },
              outputJson: {
                agentState: "WAITING_PO_APPROVAL",
                requiresHumanApproval: true,
              },
              status: AgentStepStatus.PAUSED_FOR_HUMAN,
            },
          ],
        },
      },
    });
  }
}

export async function resetDemoDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.agentStep.deleteMany(),
    prisma.escrowLedger.deleteMany(),
    prisma.qcReport.deleteMany(),
    prisma.subPo.deleteMany(),
    prisma.order.deleteMany(),
  ]);

  await seedDatabase(prisma);
}
