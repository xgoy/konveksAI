export type WorkshopSpecialty = "KEMEJA" | "KAOS" | "JAKET" | "CELANA";

export type OrderAgentState =
  | "IDLE"
  | "PLANNING"
  | "WAITING_PO_APPROVAL"
  | "IN_PRODUCTION"
  | "WAITING_QC_APPROVAL"
  | "COMPLETED"
  | "CANCELLED";

export type SubPoStatus =
  | "DRAFT"
  | "DISPATCHED"
  | "SUBMITTED_FOR_QC"
  | "REWORK_REQUIRED"
  | "APPROVED";

export interface WorkshopDto {
  id: string;
  code: string;
  name: string;
  clusterCity: string;
  specialty: WorkshopSpecialty;
  dailyCapacityPcs: number;
  availableCapacityPcs: number;
  costPerPcsIdr: number;
  qcScore: number;
  onTimeRate: number;
  contactHandle: string;
  isActive: boolean;
}

export interface MaterialDto {
  id: string;
  sku: string;
  name: string;
  category: WorkshopSpecialty;
  unit: string;
  metersPerPcs: number;
  retailPriceIdr: number;
  bulkPriceIdr: number;
  bulkMinQty: number;
  supplierName: string;
  leadTimeDays: number;
}

export interface QcChecklistItem {
  item: string;
  passed: boolean;
  observation: string;
}

export interface QcReportDto {
  id: string;
  subPoId: string;
  imageUrl: string;
  aiVerdict: "RECOMMEND_PASS" | "RECOMMEND_REWORK";
  aiConfidence: number;
  aiChecklistJson: QcChecklistItem[];
  aiSummary: string;
  humanDecision: "PENDING" | "APPROVED" | "REJECTED_REWORK";
  humanNotes: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface SubPoDto {
  id: string;
  orderId: string;
  workshopId: string;
  poNumber: string;
  allocatedQty: number;
  unitCostIdr: number;
  subtotalIdr: number;
  targetDueDate: string;
  status: SubPoStatus;
  webhookSentAt: string | null;
  workshop: WorkshopDto;
  qcReports: QcReportDto[];
}

export interface EscrowLedgerDto {
  id: string;
  orderId: string;
  subPoId: string | null;
  entryType:
    | "LOCK_FUNDS"
    | "RELEASE_DP_MATERIAL"
    | "RELEASE_FINAL_QC"
    | "HOLD_REWORK";
  amountIdr: number;
  status: "LOCKED" | "RELEASED" | "HELD";
  approvedBy: string | null;
  note: string | null;
  createdAt: string;
}

export interface AgentStepDto {
  id: string;
  orderId: string;
  stepOrder: number;
  phase: "PLANNING" | "DISPATCH" | "QC_INSPECTION" | "SETTLEMENT";
  toolName: string;
  reasoningNote: string;
  inputJson: Record<string, unknown>;
  outputJson: Record<string, unknown>;
  status: "SUCCESS" | "PAUSED_FOR_HUMAN" | "FAILED";
  createdAt: string;
}

export interface ProductSpecJson {
  garmentType?: string;
  style?: string;
  color?: string;
  materialSku?: string;
  qcChecklist?: string[];
}

export interface OrderDto {
  id: string;
  orderCode: string;
  brandName: string;
  promptText: string;
  productSpecJson: ProductSpecJson;
  totalQty: number;
  deadlineDays: number;
  maxBudgetIdr: number;
  estimatedTotalIdr: number | null;
  bulkSavingsIdr: number | null;
  agentState: OrderAgentState;
  createdAt: string;
  subPos: SubPoDto[];
  escrowEntries: EscrowLedgerDto[];
  agentSteps: AgentStepDto[];
}

export interface OverviewResponse {
  workshops: WorkshopDto[];
  materials: MaterialDto[];
  orders: OrderDto[];
  metrics: {
    activeWorkshopCount: number;
    totalWorkshopCount: number;
    totalAvailableCapacity: number;
    orderCount: number;
    pendingGateCount: number;
    totalBulkSavingsIdr: number;
  };
  environment: {
    aiConfigured: boolean;
    geminiModel: string;
    webhookChannel: "telegram" | "discord" | "sandbox";
  };
}
