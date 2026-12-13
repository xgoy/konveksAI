"use client";

import { useState, type ChangeEvent } from "react";
import { formatDateShort, formatIdr, SUB_PO_STATUS_LABEL } from "@/lib/format";
import type { OrderDto, SubPoDto } from "@/types/konveksai";

const DEMO_SAMPLES = [
  {
    id: "pass",
    label: "Sampel Sintetis: Jahitan Rapi (Lulus)",
    imageUrl: "/demo-qc/pass-sample.png",
  },
  {
    id: "rework",
    label: "Sampel Sintetis: Noda & Benang Lepas (Cacat)",
    imageUrl: "/demo-qc/rework-sample.png",
  },
] as const;

export function PortalKonveksiPanel({
  order,
  aiConfigured,
  onInspectSuccess,
  onSwitchToBrand,
}: {
  order: OrderDto;
  aiConfigured: boolean;
  onInspectSuccess: (updatedOrder: OrderDto, message: string) => void;
  onSwitchToBrand: () => void;
}) {
  const [selectedImages, setSelectedImages] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorBySubPo, setErrorBySubPo] = useState<Record<string, string>>({});

  function handleSelectSample(subPoId: string, url: string) {
    setSelectedImages((prev) => ({ ...prev, [subPoId]: url }));
    setErrorBySubPo((prev) => {
      const next = { ...prev };
      delete next[subPoId];
      return next;
    });
  }

  function handleFileChange(subPoId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorBySubPo((prev) => ({
        ...prev,
        [subPoId]: "Ukuran file maksimal 4 MB.",
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        handleSelectSample(subPoId, reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleInspect(subPo: SubPoDto) {
    const imageUrl = selectedImages[subPo.id] ?? DEMO_SAMPLES[0].imageUrl;
    setSubmittingId(subPo.id);
    setErrorBySubPo((prev) => {
      const next = { ...prev };
      delete next[subPo.id];
      return next;
    });

    try {
      const response = await fetch(`/api/sub-pos/${subPo.id}/inspect-qc`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        order?: OrderDto;
        error?: string;
      };

      if (!response.ok || !body.order) {
        throw new Error(
          body.error ?? `Inspeksi Vision QC gagal (HTTP ${response.status}).`
        );
      }

      onInspectSuccess(
        body.order,
        `Vision AI selesai memeriksa ${subPo.poNumber}. Eksekusi berhenti di Gate 2 menunggu validasi PIC Brand.`
      );
    } catch (err) {
      setErrorBySubPo((prev) => ({
        ...prev,
        [subPo.id]:
          err instanceof Error
            ? err.message
            : "Gagal menjalankan inspeksi Vision AI.",
      }));
    } finally {
      setSubmittingId(null);
    }
  }

  if (order.agentState === "WAITING_PO_APPROVAL") {
    return (
      <div className="rounded-xl border border-[#B45309]/35 bg-[#FEF3C7]/60 p-5 dark:border-[#F59E0B]/35 dark:bg-[#181510]">
        <h2 className="text-base font-bold text-[#09090b] dark:text-[#fafafa]">
          Belum Ada PO yang Dikirim ke Konveksi
        </h2>
        <p className="mt-2 text-sm text-zinc-700 dark:text-zinc-300">
          Order <span className="font-mono font-semibold">{order.orderCode}</span> masih menunggu
          otorisasi Gate 1 di Workspace Brand. Setujui pengiriman PO terlebih dahulu agar
          konveksi dapat mengirim foto hasil jahitan.
        </p>
        <button
          type="button"
          onClick={onSwitchToBrand}
          className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#B45309] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
        >
          Kembali ke Workspace Brand (Gate 1)
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900/10 pb-4 dark:border-white/10">
        <div>
          <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
            PORTAL KONVEKSI / SUB-PO AKTIF
          </p>
          <h2 className="mt-1 text-lg font-bold text-[#09090b] dark:text-[#fafafa]">
            Kirim Foto Sampel Produksi untuk Inspeksi Vision AI
          </h2>
        </div>
        {!aiConfigured ? (
          <span className="rounded-md border border-[#B45309]/35 bg-[#FEF3C7] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#92400E] dark:border-[#F59E0B]/35 dark:bg-[#181510] dark:text-[#FBBF24]">
            GEMINI_API_KEY belum diisi di .env
          </span>
        ) : null}
      </div>

      <div className="space-y-4">
        {order.subPos.map((subPo) => {
          const canUpload =
            subPo.status === "DISPATCHED" || subPo.status === "REWORK_REQUIRED";
          const activePreview =
            selectedImages[subPo.id] ?? DEMO_SAMPLES[0].imageUrl;
          const isBusy = submittingId === subPo.id;
          const rowError = errorBySubPo[subPo.id];

          return (
            <section
              key={subPo.id}
              className="rounded-xl border border-zinc-900/10 bg-zinc-50 p-4 dark:border-white/10 dark:bg-[#18181b]"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {subPo.poNumber} / {subPo.workshop.clusterCity}
                  </p>
                  <h3 className="text-base font-bold text-[#09090b] dark:text-[#fafafa]">
                    {subPo.workshop.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                    Alokasi {subPo.allocatedQty.toLocaleString("id-ID")} pcs, nilai{" "}
                    <span className="font-mono">{formatIdr(subPo.subtotalIdr)}</span>, tenggat{" "}
                    {formatDateShort(subPo.targetDueDate)}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                    subPo.status === "REWORK_REQUIRED"
                      ? "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#1F1214] dark:text-[#FCA5A5]"
                      : "border border-zinc-900/12 bg-white text-zinc-800 dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-200"
                  }`}
                >
                  {SUB_PO_STATUS_LABEL[subPo.status] ?? subPo.status}
                </span>
              </div>

              {canUpload ? (
                <div className="mt-4 grid grid-cols-1 gap-4 border-t border-zinc-900/10 pt-4 dark:border-white/10 md:grid-cols-12">
                  <div className="md:col-span-5">
                    <div className="overflow-hidden rounded-lg border border-zinc-900/12 dark:border-white/12">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activePreview}
                        alt={`Pratinjau foto sampel QC untuk ${subPo.poNumber}`}
                        width={320}
                        height={240}
                        className="aspect-[4/3] w-full object-cover"
                      />
                    </div>
                    <p className="mt-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {activePreview.startsWith("/demo-qc/")
                        ? "Sampel Sintetis Demo (dapat diganti foto asli)"
                        : "Foto unggahan perangkat"}
                    </p>
                  </div>

                  <div className="flex flex-col justify-between gap-3 md:col-span-7">
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        Pilih sampel demo 1 klik atau unggah foto pakaian:
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {DEMO_SAMPLES.map((sample) => {
                          const selected = activePreview === sample.imageUrl;
                          return (
                            <button
                              key={sample.id}
                              type="button"
                              onClick={() => handleSelectSample(subPo.id, sample.imageUrl)}
                              aria-pressed={selected}
                              className={`min-h-11 rounded-lg border px-3 py-2 text-left text-xs font-medium ${
                                selected
                                  ? "border-[#09090b] bg-[#09090b] text-white dark:border-[#fafafa] dark:bg-[#fafafa] dark:text-[#09090b]"
                                  : "border-zinc-900/15 bg-white text-zinc-800 hover:bg-zinc-100 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                              }`}
                            >
                              {sample.label}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label
                          htmlFor={`file-${subPo.id}`}
                          className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          Atau unggah foto PNG/JPEG/WebP (maks. 4 MB)
                        </label>
                        <input
                          id={`file-${subPo.id}`}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => handleFileChange(subPo.id, e)}
                          className="mt-1.5 block w-full rounded-lg border border-zinc-900/15 bg-white px-3 py-2 text-xs text-zinc-800 dark:border-white/15 dark:bg-zinc-900 dark:text-zinc-200"
                        />
                      </div>
                    </div>

                    {rowError ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-red-700/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B] dark:border-red-400/35 dark:bg-[#1F1214] dark:text-[#FCA5A5]"
                      >
                        {rowError}
                      </div>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleInspect(subPo)}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#B45309] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
                    >
                      {isBusy
                        ? "Gemini Vision sedang memeriksa foto sampel..."
                        : `Kirim ${subPo.poNumber} ke Inspeksi Vision AI`}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-900/10 pt-3 text-xs text-zinc-600 dark:border-white/10 dark:text-zinc-400">
                  <span>
                    {subPo.status === "SUBMITTED_FOR_QC"
                      ? "Laporan Vision AI siap divalidasi oleh PIC Brand di Gate 2."
                      : "QC lulus dan termin pelunasan 50% sudah dicairkan."}
                  </span>
                  {subPo.status === "SUBMITTED_FOR_QC" ? (
                    <button
                      type="button"
                      onClick={onSwitchToBrand}
                      className="inline-flex min-h-11 items-center rounded-lg bg-[#B45309] px-3.5 text-xs font-semibold text-white dark:bg-[#F59E0B] dark:text-[#09090b]"
                    >
                      Buka Gate 2 di Workspace Brand
                    </button>
                  ) : null}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
