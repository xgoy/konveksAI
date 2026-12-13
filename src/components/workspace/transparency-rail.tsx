"use client";

import { useState } from "react";
import { formatIdr, formatTimeShort } from "@/lib/format";
import type { OrderDto, WorkshopDto } from "@/types/konveksai";

type RailTab = "trace" | "escrow" | "workshops";

const ENTRY_TYPE_LABEL: Record<string, string> = {
  LOCK_FUNDS: "Dana Kontrak Dikunci",
  RELEASE_DP_MATERIAL: "Cair Termin 1 (DP Bahan 50%)",
  RELEASE_FINAL_QC: "Cair Termin 2 (Pelunasan QC)",
  HOLD_REWORK: "Ditahan (Menunggu Rework)",
};

export function TransparencyRail({
  order,
  workshops,
}: {
  order: OrderDto | null;
  workshops: WorkshopDto[];
}) {
  const [activeTab, setActiveTab] = useState<RailTab>("trace");

  const steps = order?.agentSteps ?? [];
  const escrowEntries = order?.escrowEntries ?? [];

  const lockedTotal = escrowEntries
    .filter((entry) => entry.entryType === "LOCK_FUNDS")
    .reduce((sum, entry) => sum + entry.amountIdr, 0);
  const releasedTotal = escrowEntries
    .filter((entry) => entry.status === "RELEASED")
    .reduce((sum, entry) => sum + entry.amountIdr, 0);
  const heldTotal = escrowEntries
    .filter((entry) => entry.status === "HELD")
    .reduce((sum, entry) => sum + entry.amountIdr, 0);

  return (
    <aside className="rounded-xl border border-zinc-900/10 bg-white p-4 transition-colors duration-200 dark:border-white/10 dark:bg-[#111113] sm:p-5">
      <div
        role="tablist"
        aria-label="Panel transparansi agen, escrow, dan klaster konveksi"
        className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-900/10 bg-zinc-100 p-1 dark:border-white/10 dark:bg-[#18181b]"
      >
        <button
          type="button"
          role="tab"
          id="tab-trace"
          aria-selected={activeTab === "trace"}
          aria-controls="panel-trace"
          onClick={() => setActiveTab("trace")}
          className={`min-h-11 rounded-md px-2 text-xs font-semibold ${
            activeTab === "trace"
              ? "bg-white text-[#09090b] shadow-xs dark:bg-[#09090b] dark:text-[#fafafa]"
              : "text-zinc-600 hover:text-[#09090b] dark:text-zinc-400 dark:hover:text-[#fafafa]"
          }`}
        >
          Agent Trace ({steps.length})
        </button>
        <button
          type="button"
          role="tab"
          id="tab-escrow"
          aria-selected={activeTab === "escrow"}
          aria-controls="panel-escrow"
          onClick={() => setActiveTab("escrow")}
          className={`min-h-11 rounded-md px-2 text-xs font-semibold ${
            activeTab === "escrow"
              ? "bg-white text-[#09090b] shadow-xs dark:bg-[#09090b] dark:text-[#fafafa]"
              : "text-zinc-600 hover:text-[#09090b] dark:text-zinc-400 dark:hover:text-[#fafafa]"
          }`}
        >
          Escrow ({escrowEntries.length})
        </button>
        <button
          type="button"
          role="tab"
          id="tab-workshops"
          aria-selected={activeTab === "workshops"}
          aria-controls="panel-workshops"
          onClick={() => setActiveTab("workshops")}
          className={`min-h-11 rounded-md px-2 text-xs font-semibold ${
            activeTab === "workshops"
              ? "bg-white text-[#09090b] shadow-xs dark:bg-[#09090b] dark:text-[#fafafa]"
              : "text-zinc-600 hover:text-[#09090b] dark:text-zinc-400 dark:hover:text-[#fafafa]"
          }`}
        >
          Klaster ({workshops.length})
        </button>
      </div>

      {activeTab === "trace" ? (
        <div
          key="panel-trace"
          id="panel-trace"
          role="tabpanel"
          aria-labelledby="tab-trace"
          className="fade-enter mt-4 space-y-3"
        >
          {steps.length === 0 ? (
            <div className="rounded-lg border border-zinc-900/10 bg-zinc-50 p-4 text-sm text-zinc-600 dark:border-white/10 dark:bg-[#18181b] dark:text-zinc-400">
              Belum ada eksekusi agen untuk order ini. Kirim instruksi produksi di panel kiri
              untuk melihat pemanggilan tool secara langsung.
            </div>
          ) : (
            steps.map((step) => {
              const isPaused = step.status === "PAUSED_FOR_HUMAN";
              const isFailed = step.status === "FAILED";

              return (
                <article
                  key={step.id}
                  className={`rounded-lg border p-3.5 ${
                    isPaused
                      ? "border-[#B45309]/40 bg-[#FEF3C7]/60 dark:border-[#F59E0B]/40 dark:bg-[#181510]"
                      : isFailed
                        ? "border-red-700/35 bg-[#FEF2F2] dark:border-red-400/35 dark:bg-[#1F1214]"
                        : "border-zinc-900/10 bg-zinc-50 dark:border-white/10 dark:bg-[#18181b]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                        {String(step.stepOrder).padStart(2, "0")}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          isPaused
                            ? "bg-[#FEF3C7] text-[#92400E] dark:bg-[#F59E0B]/15 dark:text-[#FBBF24]"
                            : isFailed
                              ? "bg-red-100 text-[#991B1B] dark:bg-red-500/15 dark:text-[#FCA5A5]"
                              : "border border-zinc-900/12 bg-white text-zinc-700 dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-300"
                        }`}
                      >
                        {isPaused
                          ? "JEDA MANUSIA"
                          : isFailed
                            ? "GAGAL"
                            : "SELESAI"}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {formatTimeShort(step.createdAt)}
                    </span>
                  </div>

                  <p className="mt-2 font-mono text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">
                    {step.toolName}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    {step.reasoningNote}
                  </p>

                  <details className="mt-2.5">
                    <summary className="text-xs font-medium text-zinc-700 underline-offset-2 hover:text-[#09090b] hover:underline dark:text-zinc-300 dark:hover:text-white">
                      Lihat payload input &amp; output JSON
                    </summary>
                    <pre className="mt-2 max-h-48 overflow-x-auto rounded-lg border border-zinc-900/10 bg-[#09090b] p-2.5 font-mono text-[11px] leading-4 text-zinc-200 dark:border-white/10">
                      {JSON.stringify(
                        { input: step.inputJson, output: step.outputJson },
                        null,
                        2
                      )}
                    </pre>
                  </details>
                </article>
              );
            })
          )}
        </div>
      ) : null}

      {activeTab === "escrow" ? (
        <div
          key="panel-escrow"
          id="panel-escrow"
          role="tabpanel"
          aria-labelledby="tab-escrow"
          className="fade-enter mt-4 space-y-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-zinc-900/10 bg-zinc-50 p-3 dark:border-white/10 dark:bg-[#18181b]">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Dana Terkunci</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                {formatIdr(lockedTotal)}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-900/10 bg-zinc-50 p-3 dark:border-white/10 dark:bg-[#18181b]">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Total Dicairkan</p>
              <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                {formatIdr(releasedTotal)}
              </p>
            </div>
          </div>

          {heldTotal > 0 ? (
            <div className="rounded-lg border border-[#B45309]/35 bg-[#FEF3C7] p-3 dark:border-[#F59E0B]/35 dark:bg-[#181510]">
              <p className="text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
                Dana Ditahan Rework: {formatIdr(heldTotal)}
              </p>
            </div>
          ) : null}

          {escrowEntries.length === 0 ? (
            <div className="rounded-lg border border-zinc-900/10 bg-zinc-50 p-4 text-sm text-zinc-600 dark:border-white/10 dark:bg-[#18181b] dark:text-zinc-400">
              Belum ada mutasi escrow. Setujui Gate 1 di panel kiri untuk mengunci dana kontrak
              dan mencairkan DP bahan 50%.
            </div>
          ) : (
            escrowEntries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-lg border border-zinc-900/10 bg-zinc-50 p-3.5 dark:border-white/10 dark:bg-[#18181b]"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">
                    {ENTRY_TYPE_LABEL[entry.entryType] ?? entry.entryType}
                  </p>
                  <p className="font-mono text-xs font-semibold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                    {formatIdr(entry.amountIdr)}
                  </p>
                </div>
                {entry.note ? (
                  <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                    {entry.note}
                  </p>
                ) : null}
                <p className="mt-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  Status: {entry.status}
                  {entry.approvedBy ? ` / PIC: ${entry.approvedBy}` : ""}
                </p>
              </div>
            ))
          )}
        </div>
      ) : null}

      {activeTab === "workshops" ? (
        <div
          key="panel-workshops"
          id="panel-workshops"
          role="tabpanel"
          aria-labelledby="tab-workshops"
          className="fade-enter mt-4 max-h-[540px] divide-y divide-zinc-900/10 overflow-y-auto rounded-lg border border-zinc-900/10 dark:divide-white/10 dark:border-white/10"
        >
          {workshops.map((workshop) => (
            <div
              key={workshop.id}
              className="bg-zinc-50/70 p-3.5 dark:bg-[#18181b]/70"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa]">
                    {workshop.name}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {workshop.code}, {workshop.clusterCity}, {workshop.specialty}
                  </p>
                </div>
                <span className="rounded-md border border-zinc-900/12 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-300">
                  {workshop.isActive ? `QC ${workshop.qcScore}` : "Nonaktif"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                <span>
                  Tersedia: {workshop.availableCapacityPcs.toLocaleString("id-ID")} pcs
                </span>
                <span>Jahit: {formatIdr(workshop.costPerPcsIdr)}/pcs</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </aside>
  );
}
