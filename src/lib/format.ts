export function formatIdr(amount: number | null | undefined): string {
  const safe = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  return `Rp${Math.round(safe).toLocaleString("id-ID")}`;
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export const ORDER_STATE_LABEL: Record<string, string> = {
  IDLE: "Siap",
  PLANNING: "Menyusun Rencana",
  WAITING_PO_APPROVAL: "Gate 1: Menunggu Persetujuan PO",
  IN_PRODUCTION: "Dalam Produksi",
  WAITING_QC_APPROVAL: "Gate 2: Menunggu Validasi QC",
  COMPLETED: "Selesai & Lunas",
  CANCELLED: "Dibatalkan",
};

export const SUB_PO_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draf",
  DISPATCHED: "Terkirim ke Konveksi",
  SUBMITTED_FOR_QC: "Menunggu Validasi QC",
  REWORK_REQUIRED: "Perlu Rework",
  APPROVED: "Lulus QC & Lunas",
};
