"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { GlassSurface } from "@/components/glass";
import { ThemeToggle } from "@/components/theme-toggle";
import { PortalKonveksiPanel } from "@/components/workspace/portal-konveksi-panel";
import { TransparencyRail } from "@/components/workspace/transparency-rail";
import {
  formatDateShort,
  formatIdr,
  ORDER_STATE_LABEL,
  SUB_PO_STATUS_LABEL,
} from "@/lib/format";
import type { OrderDto, OverviewResponse, QcReportDto } from "@/types/konveksai";

type RoleView = "brand" | "workshop";

const PROMPT_PRESETS = [
  {
    label: "Preset 1: 1.200 Kemeja Linen Sage",
    brandName: "Sora Wear Lokal (Demo)",
    promptText:
      "Produksi 1.200 kemeja linen oversized warna sage green, deadline 18 hari, budget maksimal Rp115.000.000.",
  },
  {
    label: "Preset 2: 2.000 Kaos Combed 24s",
    brandName: "Loka Streetwear (Demo)",
    promptText:
      "Produksi 2.000 kaos cotton combed 24s warna hitam untuk rilis koleksi baru, deadline 14 hari, budget maksimal Rp95.000.000.",
  },
] as const;

export function WorkspaceClient() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [roleView, setRoleView] = useState<RoleView>("brand");
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [orderMenuOpen, setOrderMenuOpen] = useState(false);
  const orderMenuRef = useRef<HTMLDivElement | null>(null);
  const orderTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [brandName, setBrandName] = useState<string>(PROMPT_PRESETS[0].brandName);
  const [promptText, setPromptText] = useState<string>(PROMPT_PRESETS[0].promptText);
  const [planning, setPlanning] = useState(false);

  const [editedQtys, setEditedQtys] = useState<Record<string, number>>({});
  const [approverName, setApproverName] = useState("Raka Pratama (PIC Brand Demo)");
  const [approvingPo, setApprovingPo] = useState(false);

  const [qcValidatorName, setQcValidatorName] = useState("Nadia Putri (PIC QC Demo)");
  const [qcNotesByReport, setQcNotesByReport] = useState<Record<string, string>>({});
  const [decidingReportId, setDecidingReportId] = useState<string | null>(null);

  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
    webhookPreview?: string;
  } | null>(null);

  const fetchOverview = useCallback(async (preferredOrderId?: string) => {
    try {
      const response = await fetch("/api/overview", { cache: "no-store" });
      const body = (await response.json().catch(() => ({}))) as OverviewResponse & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(body.error ?? `Gagal memuat workspace (HTTP ${response.status}).`);
      }

      setOverview(body);
      setLoadError(null);
      setEditedQtys({});
      setSelectedOrderId((prev) => {
        if (preferredOrderId && body.orders.some((o) => o.id === preferredOrderId)) {
          return preferredOrderId;
        }
        if (prev && body.orders.some((o) => o.id === prev)) {
          return prev;
        }
        return body.orders[0]?.id ?? "";
      });
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Gagal terhubung ke server KonveksAI."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initialLoad() {
      try {
        const response = await fetch("/api/overview", { cache: "no-store" });
        const body = (await response.json().catch(() => ({}))) as OverviewResponse & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(
            body.error ?? `Gagal memuat workspace (HTTP ${response.status}).`
          );
        }
        if (!cancelled) {
          setOverview(body);
          setLoadError(null);
          setSelectedOrderId(body.orders[0]?.id ?? "");
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Gagal terhubung ke server KonveksAI."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!orderMenuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOrderMenuOpen(false);
        orderTriggerRef.current?.focus();
      }
    }
    function onPointerDown(event: MouseEvent) {
      if (
        orderMenuRef.current &&
        !orderMenuRef.current.contains(event.target as Node)
      ) {
        setOrderMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [orderMenuOpen]);

  const selectedOrder: OrderDto | null =
    overview?.orders.find((o) => o.id === selectedOrderId) ??
    overview?.orders[0] ??
    null;

  async function handlePlanSubmit(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    if (promptText.trim().length < 10) {
      setFeedback({
        kind: "error",
        text: "Tulis instruksi produksi minimal 10 karakter (cantumkan jumlah pcs, jenis pakaian, deadline, dan budget).",
      });
      return;
    }

    setPlanning(true);
    try {
      const response = await fetch("/api/orders/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: brandName.trim() || "Brand Lokal (Demo)",
          promptText: promptText.trim(),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        order?: OrderDto;
        error?: string;
      };

      if (!response.ok || !body.order) {
        throw new Error(
          body.error ?? `Gagal menyusun rencana PO (HTTP ${response.status}).`
        );
      }

      await fetchOverview(body.order.id);
      setRoleView("brand");
      setFeedback({
        kind: "success",
        text: `Agen selesai menyusun ${body.order.orderCode} (${body.order.subPos.length} Sub-PO) dan berhenti di Gate 1 menunggu otorisasi Anda.`,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Terjadi kendala saat menjalankan Agentic Planner.",
      });
    } finally {
      setPlanning(false);
    }
  }

  async function handleApproveGate1() {
    if (!selectedOrder) return;
    setFeedback(null);
    setApprovingPo(true);

    try {
      const adjustedAllocations = selectedOrder.subPos.map((subPo) => ({
        subPoId: subPo.id,
        allocatedQty: Math.max(1, editedQtys[subPo.id] ?? subPo.allocatedQty),
      }));

      const response = await fetch(`/api/orders/${selectedOrder.id}/approve-po`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvedBy: approverName.trim() || "PIC Brand Demo",
          adjustedAllocations,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        order?: OrderDto;
        webhook?: {
          channel: string;
          delivered?: boolean;
          error?: string;
          messagePreview: string;
        };
        error?: string;
      };

      if (!response.ok || !body.order) {
        throw new Error(
          body.error ?? `Gagal menyetujui Gate 1 (HTTP ${response.status}).`
        );
      }

      await fetchOverview(body.order.id);
      const webhookStatusText =
        body.webhook && body.webhook.delivered === false
          ? `channel: ${body.webhook.channel}, pengiriman gagal: ${body.webhook.error ?? "cek URL/token"}`
          : `channel: ${body.webhook?.channel ?? "sandbox"}`;
      setFeedback({
        kind: "success",
        text: `Gate 1 disetujui. ${body.order.subPos.length} Sub-PO dikirim ke konveksi (${webhookStatusText}) dan DP bahan 50% tercatat di Escrow Ledger.`,
        webhookPreview: body.webhook?.messagePreview,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Gagal mengeksekusi Gate 1.",
      });
    } finally {
      setApprovingPo(false);
    }
  }

  async function handleDecideGate2(
    report: QcReportDto,
    decision: "APPROVED" | "REJECTED_REWORK"
  ) {
    if (!selectedOrder) return;
    setFeedback(null);
    setDecidingReportId(report.id);

    try {
      const response = await fetch(`/api/qc-reports/${report.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          humanDecision: decision,
          approvedBy: qcValidatorName.trim() || "PIC QC Demo",
          humanNotes: qcNotesByReport[report.id] ?? "",
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        order?: OrderDto;
        webhook?: {
          channel: string;
          delivered?: boolean;
          error?: string;
          messagePreview: string;
        };
        error?: string;
      };

      if (!response.ok || !body.order) {
        throw new Error(
          body.error ?? `Gagal memproses keputusan Gate 2 (HTTP ${response.status}).`
        );
      }

      await fetchOverview(body.order.id);
      const webhookStatusText =
        body.webhook && body.webhook.delivered === false
          ? ` (webhook ${body.webhook.channel} gagal: ${body.webhook.error ?? "cek URL/token"})`
          : ` (webhook: ${body.webhook?.channel ?? "sandbox"})`;
      setFeedback({
        kind: "success",
        text:
          decision === "APPROVED"
            ? `Gate 2 disetujui. Termin pelunasan 50% dicairkan dan skor QC konveksi diperbarui${webhookStatusText}.`
            : `Gate 2 memutuskan Rework. Dana termin 2 ditahan di escrow dan notifikasi perbaikan dikirim ke konveksi${webhookStatusText}.`,
        webhookPreview: body.webhook?.messagePreview,
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Gagal memproses keputusan Gate 2.",
      });
    } finally {
      setDecidingReportId(null);
    }
  }

  async function handleResetDemo() {
    setFeedback(null);
    setResetting(true);
    try {
      const response = await fetch("/api/demo/reset", { method: "POST" });
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(body.error ?? `Gagal reset demo (HTTP ${response.status}).`);
      }

      await fetchOverview();
      setRoleView("brand");
      setBrandName(PROMPT_PRESETS[0].brandName);
      setPromptText(PROMPT_PRESETS[0].promptText);
      setFeedback({
        kind: "success",
        text: body.message ?? "Data demo sintetis berhasil dipulihkan.",
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Gagal mereset database demo.",
      });
    } finally {
      setResetting(false);
    }
  }

  const liveTotalQty = selectedOrder
    ? selectedOrder.subPos.reduce(
        (sum, sp) => sum + (editedQtys[sp.id] ?? sp.allocatedQty),
        0
      )
    : 0;
  const liveTotalIdr = selectedOrder
    ? selectedOrder.subPos.reduce(
        (sum, sp) => sum + (editedQtys[sp.id] ?? sp.allocatedQty) * sp.unitCostIdr,
        0
      )
    : 0;
  const liveDp50Idr = Math.round(liveTotalIdr * 0.5);
  const isWithinBudget = selectedOrder
    ? liveTotalIdr <= selectedOrder.maxBudgetIdr
    : true;

  const pendingQcItems = selectedOrder
    ? selectedOrder.subPos.flatMap((subPo) =>
        subPo.qcReports
          .filter((report) => report.humanDecision === "PENDING")
          .map((report) => ({ subPo, report }))
      )
    : [];

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#09090b] transition-colors duration-200 dark:bg-[#09090b] dark:text-[#fafafa]">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-[#B45309] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white dark:focus:bg-[#F59E0B] dark:focus:text-[#09090b]"
      >
        Langsung ke ruang kerja utama
      </a>

      {/* Single floating NyxUI Glass surface on /workspace (strict R-10 & Apple liquid-glass compliance) */}
      <header className="sticky top-0 z-40 px-4 pt-3.5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <GlassSurface tier="chrome" className="rounded-xl px-4 py-2 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center text-base font-bold tracking-tight text-[#09090b] dark:text-[#fafafa]"
                >
                  KonveksAI
                </Link>

                <div
                  role="group"
                  aria-label="Pilih sudut pandang peran"
                  className="inline-flex rounded-lg border border-zinc-900/10 bg-zinc-100 p-1 dark:border-white/10 dark:bg-[#18181b]"
                >
                  <button
                    type="button"
                    aria-pressed={roleView === "brand"}
                    onClick={() => setRoleView("brand")}
                    className={`min-h-11 rounded-md px-3.5 text-xs font-semibold ${
                      roleView === "brand"
                        ? "bg-white text-[#09090b] shadow-xs dark:bg-[#09090b] dark:text-[#fafafa]"
                        : "text-zinc-600 hover:text-[#09090b] dark:text-zinc-400 dark:hover:text-[#fafafa]"
                    }`}
                  >
                    Workspace Brand
                  </button>
                  <button
                    type="button"
                    aria-pressed={roleView === "workshop"}
                    onClick={() => setRoleView("workshop")}
                    className={`min-h-11 rounded-md px-3.5 text-xs font-semibold ${
                      roleView === "workshop"
                        ? "bg-white text-[#09090b] shadow-xs dark:bg-[#09090b] dark:text-[#fafafa]"
                        : "text-zinc-600 hover:text-[#09090b] dark:text-zinc-400 dark:hover:text-[#fafafa]"
                    }`}
                  >
                    Portal Konveksi
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {overview && overview.orders.length > 0 && selectedOrder ? (
                  <div ref={orderMenuRef} className="relative">
                    <button
                      ref={orderTriggerRef}
                      id="order-selector"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={orderMenuOpen}
                      aria-label="Pilih order aktif"
                      onClick={() => setOrderMenuOpen((open) => !open)}
                      className="inline-flex h-11 items-center gap-2.5 rounded-lg border border-zinc-900/15 bg-white px-3 font-mono text-xs font-medium text-[#09090b] transition-colors hover:bg-zinc-100 active:scale-[0.98] dark:border-white/15 dark:bg-[#18181b] dark:text-[#fafafa] dark:hover:bg-zinc-800"
                    >
                      <span>
                        {selectedOrder.orderCode} ({selectedOrder.totalQty} pcs)
                      </span>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className={`text-zinc-500 transition-transform dark:text-zinc-400 ${
                          orderMenuOpen ? "rotate-180" : ""
                        }`}
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>

                    {orderMenuOpen ? (
                      <div
                        role="listbox"
                        aria-label="Daftar order aktif"
                        className="fade-enter absolute right-0 top-full z-50 mt-2 w-72 rounded-xl border border-zinc-900/12 bg-white p-1.5 shadow-lg dark:border-white/12 dark:bg-[#111113]"
                      >
                        {overview.orders.map((order) => {
                          const isSelected = order.id === selectedOrder.id;
                          return (
                            <button
                              key={order.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSelectedOrderId(order.id);
                                setEditedQtys({});
                                setOrderMenuOpen(false);
                              }}
                              className={`flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 py-2 text-left transition-colors ${
                                isSelected
                                  ? "bg-zinc-100 text-[#09090b] dark:bg-[#18181b] dark:text-[#fafafa]"
                                  : "text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-300 dark:hover:bg-zinc-900"
                              }`}
                            >
                              <span className="font-mono text-xs font-semibold">
                                {order.orderCode} ({order.totalQty} pcs)
                              </span>
                              <span className="mt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                                {order.brandName} ·{" "}
                                {ORDER_STATE_LABEL[order.agentState] ??
                                  order.agentState}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {overview ? (
                  <span className="hidden h-11 items-center rounded-lg border border-zinc-900/10 bg-zinc-100 px-3 font-mono text-[11px] font-medium text-zinc-700 dark:border-white/10 dark:bg-[#18181b] dark:text-zinc-300 xl:inline-flex">
                    {overview.environment.geminiModel} /{" "}
                    {overview.environment.aiConfigured ? "API Aktif" : "API Key Kosong"}
                  </span>
                ) : null}

                <ThemeToggle />

                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleResetDemo()}
                  className="inline-flex min-h-11 items-center rounded-lg border border-zinc-900/15 bg-white px-3.5 text-xs font-medium text-[#09090b] transition-colors hover:bg-zinc-100 active:scale-[0.98] disabled:opacity-60 dark:border-white/15 dark:bg-zinc-900 dark:text-[#fafafa] dark:hover:bg-zinc-800"
                >
                  {resetting ? "Mereset..." : "Reset Demo"}
                </button>
              </div>
            </div>
          </GlassSurface>
        </div>
      </header>

      <main
        id="workspace-main"
        className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
      >
        <h1 className="sr-only">
          Workspace Operasional KonveksAI untuk Otorisasi PO, Vision QC, dan Escrow
        </h1>

        {feedback ? (
          <div
            role={feedback.kind === "error" ? "alert" : "status"}
            className={`fade-enter mb-5 rounded-xl border p-4 text-sm ${
              feedback.kind === "error"
                ? "border-red-700/35 bg-[#FEF2F2] text-[#991B1B] dark:border-red-400/35 dark:bg-[#1F1214] dark:text-[#FCA5A5]"
                : "border-zinc-900/15 bg-white text-[#09090b] dark:border-white/15 dark:bg-[#111113] dark:text-[#fafafa]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-medium">{feedback.text}</p>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="min-h-11 rounded-lg px-3 text-xs font-semibold underline"
              >
                Tutup
              </button>
            </div>
            {feedback.webhookPreview ? (
              <details className="mt-2">
                <summary className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                  Lihat log notifikasi webhook terkirim
                </summary>
                <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-900/10 bg-[#09090b] p-3 font-mono text-xs text-zinc-100 dark:border-white/10">
                  {feedback.webhookPreview}
                </pre>
              </details>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-xl border border-zinc-900/10 bg-white p-8 dark:border-white/10 dark:bg-[#111113]">
            <p className="font-mono text-sm text-zinc-600 dark:text-zinc-400" role="status">
              Memuat workspace, klaster konveksi, dan riwayat agen dari PostgreSQL...
            </p>
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-zinc-900/10 bg-white p-8 dark:border-white/10 dark:bg-[#111113]">
            <p className="text-base font-bold text-[#991B1B] dark:text-[#FCA5A5]" role="alert">
              Gagal memuat workspace
            </p>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchOverview()}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#B45309] px-4 text-xs font-semibold text-white dark:bg-[#F59E0B] dark:text-[#09090b]"
            >
              Muat Ulang Data
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Solid architectural workbench surface (left 8 cols) */}
            <div className="lg:col-span-8">
              <div className="rounded-xl border border-zinc-900/10 bg-white p-5 transition-colors duration-200 dark:border-white/10 dark:bg-[#111113] sm:p-6">
                {roleView === "brand" ? (
                  <div key={`brand-${selectedOrder?.id ?? "empty"}`} className="fade-enter space-y-6">
                    {/* Command Brief Composer */}
                    <section className="rounded-xl border border-zinc-900/10 bg-zinc-50 p-4 dark:border-white/10 dark:bg-[#18181b]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-[#09090b] dark:text-[#fafafa]">
                          Instruksi Produksi Baru
                        </h2>
                        <div className="flex flex-wrap gap-1.5">
                          {PROMPT_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setBrandName(preset.brandName);
                                setPromptText(preset.promptText);
                              }}
                              className="min-h-11 rounded-lg border border-zinc-900/12 bg-white px-3 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 hover:text-[#09090b] dark:border-white/12 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <form onSubmit={handlePlanSubmit} className="mt-3 space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-4">
                            <label
                              htmlFor="brand-name-input"
                              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                            >
                              Nama Brand
                            </label>
                            <input
                              id="brand-name-input"
                              type="text"
                              value={brandName}
                              onChange={(e) => setBrandName(e.target.value)}
                              placeholder="Nama brand pakaian Anda"
                              className="mt-1 min-h-11 w-full rounded-lg border border-zinc-900/15 bg-white px-3 text-sm text-[#09090b] dark:border-white/15 dark:bg-[#09090b] dark:text-[#fafafa]"
                            />
                          </div>
                          <div className="sm:col-span-8">
                            <label
                              htmlFor="prompt-text-input"
                              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                            >
                              Instruksi Pesanan (jumlah, kain, deadline, budget)
                            </label>
                            <textarea
                              id="prompt-text-input"
                              rows={2}
                              value={promptText}
                              onChange={(e) => setPromptText(e.target.value)}
                              placeholder="Contoh: Produksi 1.200 kemeja linen warna sage green, deadline 18 hari, budget maks Rp115.000.000."
                              className="mt-1 w-full rounded-lg border border-zinc-900/15 bg-white px-3 py-2 text-sm text-[#09090b] dark:border-white/15 dark:bg-[#09090b] dark:text-[#fafafa]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Agen memanggil <code className="font-mono">query_workshops</code>{" "}
                            dan <code className="font-mono">calculate_bom_and_split</code> lalu
                            berhenti di Gate 1.
                          </p>
                          <button
                            type="submit"
                            disabled={planning}
                            className="inline-flex min-h-11 items-center rounded-lg bg-[#09090b] px-5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-[#fafafa] dark:text-[#09090b] dark:hover:bg-zinc-200"
                          >
                            {planning
                              ? "Agen menyusun rencana & memanggil tools..."
                              : "Susun Rencana PO"}
                          </button>
                        </div>
                      </form>
                    </section>

                    {!selectedOrder ? (
                      <div className="rounded-xl border border-zinc-900/10 bg-zinc-50 p-6 text-sm text-zinc-600 dark:border-white/10 dark:bg-[#18181b] dark:text-zinc-400">
                        Belum ada order aktif. Gunakan formulir di atas atau tekan tombol{" "}
                        <strong>Reset Demo</strong> untuk memulihkan order demo awal.
                      </div>
                    ) : (
                      <section className="space-y-5">
                        {/* Order Header */}
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-900/10 pb-4 dark:border-white/10">
                          <div>
                            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                              {selectedOrder.orderCode} / {selectedOrder.brandName}
                            </p>
                            <h2 className="mt-1 text-xl font-bold text-[#09090b] dark:text-[#fafafa]">
                              {selectedOrder.agentState === "WAITING_PO_APPROVAL"
                                ? "Gate 1: Otorisasi Split PO & Group Buying"
                                : selectedOrder.agentState === "WAITING_QC_APPROVAL"
                                  ? "Gate 2: Validasi Vision QC & Pencairan Escrow"
                                  : selectedOrder.agentState === "COMPLETED"
                                    ? "Produksi Selesai & Escrow Lunas"
                                    : "Status Produksi Berjalan"}
                            </h2>
                            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                              {selectedOrder.promptText}
                            </p>
                          </div>
                          <span
                            className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                              selectedOrder.agentState === "WAITING_PO_APPROVAL" ||
                              selectedOrder.agentState === "WAITING_QC_APPROVAL"
                                ? "bg-[#FEF3C7] text-[#92400E] dark:bg-[#181510] dark:text-[#FBBF24]"
                                : "border border-zinc-900/12 bg-zinc-100 text-zinc-800 dark:border-white/12 dark:bg-[#18181b] dark:text-zinc-200"
                            }`}
                          >
                            {ORDER_STATE_LABEL[selectedOrder.agentState] ??
                              selectedOrder.agentState}
                          </span>
                        </div>

                        {/* Monochrome Financial Summary Row (zero competing colored boxes) */}
                        <div className="grid grid-cols-1 divide-y divide-zinc-900/10 rounded-xl border border-zinc-900/10 bg-zinc-50 dark:divide-white/10 dark:border-white/10 dark:bg-[#18181b] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                          <div className="p-4">
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Estimasi Total ({liveTotalQty.toLocaleString("id-ID")} pcs)
                            </p>
                            <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                              {formatIdr(
                                selectedOrder.agentState === "WAITING_PO_APPROVAL"
                                  ? liveTotalIdr
                                  : selectedOrder.estimatedTotalIdr
                              )}
                            </p>
                            <p
                              className={`mt-0.5 text-[11px] font-medium ${
                                isWithinBudget
                                  ? "text-zinc-600 dark:text-zinc-400"
                                  : "text-[#991B1B] dark:text-[#FCA5A5]"
                              }`}
                            >
                              {isWithinBudget
                                ? `Di bawah budget (${formatIdr(selectedOrder.maxBudgetIdr)})`
                                : `Melebihi budget (${formatIdr(selectedOrder.maxBudgetIdr)})`}
                            </p>
                          </div>

                          <div className="p-4">
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Hemat Group Buying Kain
                            </p>
                            <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                              {formatIdr(selectedOrder.bulkSavingsIdr)}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              SKU: {selectedOrder.productSpecJson.materialSku ?? "-"}
                            </p>
                          </div>

                          <div className="p-4">
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              Termin 1 (DP Bahan 50%)
                            </p>
                            <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                              {formatIdr(
                                selectedOrder.agentState === "WAITING_PO_APPROVAL"
                                  ? liveDp50Idr
                                  : Math.round((selectedOrder.estimatedTotalIdr ?? 0) * 0.5)
                              )}
                            </p>
                            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              Deadline {selectedOrder.deadlineDays} hari
                            </p>
                          </div>
                        </div>

                        {/* GATE 2 SECTION: Pending QC Reports */}
                        {pendingQcItems.length > 0 ? (
                          <div className="space-y-4">
                            {pendingQcItems.map(({ subPo, report }) => {
                              const isPassRec = report.aiVerdict === "RECOMMEND_PASS";
                              const isDeciding = decidingReportId === report.id;

                              return (
                                <div
                                  key={report.id}
                                  className="rounded-xl border border-[#B45309]/40 bg-[#FEF3C7]/45 p-4 dark:border-[#F59E0B]/40 dark:bg-[#181510]"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <p className="font-mono text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
                                        GATE 2 / {subPo.poNumber} ({subPo.workshop.name})
                                      </p>
                                      <h3 className="text-base font-bold text-[#09090b] dark:text-[#fafafa]">
                                        Hasil Inspeksi Gemini Vision ({report.aiConfidence}%)
                                      </h3>
                                    </div>
                                    <span
                                      className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold ${
                                        isPassRec
                                          ? "border border-zinc-900/15 bg-white text-[#09090b] dark:border-white/15 dark:bg-zinc-900 dark:text-[#fafafa]"
                                          : "bg-[#FEF2F2] text-[#991B1B] dark:bg-[#1F1214] dark:text-[#FCA5A5]"
                                      }`}
                                    >
                                      {isPassRec
                                        ? "Rekomendasi AI: Lulus QC"
                                        : "Rekomendasi AI: Perlu Rework"}
                                    </span>
                                  </div>

                                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
                                    <div className="md:col-span-5">
                                      <div className="overflow-hidden rounded-lg border border-zinc-900/12 dark:border-white/12">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                          src={report.imageUrl}
                                          alt={`Foto QC yang dianalisis untuk ${subPo.poNumber}`}
                                          width={320}
                                          height={240}
                                          className="aspect-[4/3] w-full object-cover"
                                        />
                                      </div>
                                      <p className="mt-2 text-xs leading-5 text-zinc-700 dark:text-zinc-300">
                                        {report.aiSummary}
                                      </p>
                                    </div>

                                    <div className="space-y-3 md:col-span-7">
                                      <ul className="divide-y divide-zinc-900/10 rounded-lg border border-zinc-900/10 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111113]">
                                        {(report.aiChecklistJson ?? []).map((item, idx) => (
                                          <li key={idx} className="px-3 py-2 text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-semibold text-[#09090b] dark:text-[#fafafa]">
                                                {item.item}
                                              </span>
                                              <span
                                                className={`font-mono text-[11px] font-semibold ${
                                                  item.passed
                                                    ? "text-zinc-700 dark:text-zinc-300"
                                                    : "text-[#991B1B] dark:text-[#FCA5A5]"
                                                }`}
                                              >
                                                {item.passed ? "LULUS" : "CACAT"}
                                              </span>
                                            </div>
                                            <p className="mt-0.5 text-zinc-600 dark:text-zinc-400">
                                              {item.observation}
                                            </p>
                                          </li>
                                        ))}
                                      </ul>

                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        <div>
                                          <label
                                            htmlFor={`validator-${report.id}`}
                                            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                          >
                                            Validator Manusia (PIC QC)
                                          </label>
                                          <input
                                            id={`validator-${report.id}`}
                                            type="text"
                                            value={qcValidatorName}
                                            onChange={(e) => setQcValidatorName(e.target.value)}
                                            className="mt-1 min-h-11 w-full rounded-lg border border-zinc-900/15 bg-white px-3 text-xs text-[#09090b] dark:border-white/15 dark:bg-[#09090b] dark:text-[#fafafa]"
                                          />
                                        </div>
                                        <div>
                                          <label
                                            htmlFor={`notes-${report.id}`}
                                            className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                          >
                                            Catatan Keputusan
                                          </label>
                                          <input
                                            id={`notes-${report.id}`}
                                            type="text"
                                            value={qcNotesByReport[report.id] ?? ""}
                                            onChange={(e) =>
                                              setQcNotesByReport((prev) => ({
                                                ...prev,
                                                [report.id]: e.target.value,
                                              }))
                                            }
                                            placeholder="Catatan pelunasan atau detail rework"
                                            className="mt-1 min-h-11 w-full rounded-lg border border-zinc-900/15 bg-white px-3 text-xs text-[#09090b] dark:border-white/15 dark:bg-[#09090b] dark:text-[#fafafa]"
                                          />
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap gap-2.5 pt-1">
                                        <button
                                          type="button"
                                          disabled={isDeciding}
                                          onClick={() =>
                                            void handleDecideGate2(report, "APPROVED")
                                          }
                                          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-[#B45309] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
                                        >
                                          {isDeciding
                                            ? "Memproses..."
                                            : "Setujui & Cairkan Termin 2"}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isDeciding}
                                          onClick={() =>
                                            void handleDecideGate2(report, "REJECTED_REWORK")
                                          }
                                          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-red-800/30 bg-[#FEF2F2] px-4 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-red-100 disabled:opacity-60 dark:border-red-400/35 dark:bg-[#1F1214] dark:text-[#FCA5A5] dark:hover:bg-red-950"
                                        >
                                          Tahan Escrow &amp; Minta Rework
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}

                        {/* Allocation Table */}
                        <div className="overflow-x-auto rounded-xl border border-zinc-900/10 dark:border-white/10">
                          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-zinc-900/10 bg-zinc-50 text-xs text-zinc-500 dark:border-white/10 dark:bg-[#18181b] dark:text-zinc-400">
                                <th className="px-4 py-3 font-medium">Konveksi &amp; Klaster</th>
                                <th className="px-3 py-3 font-medium">Skor QC</th>
                                <th className="px-3 py-3 font-medium">Alokasi Unit</th>
                                <th className="px-3 py-3 text-right font-medium">Biaya/pcs</th>
                                <th className="px-4 py-3 text-right font-medium">Subtotal</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-900/10 dark:divide-white/10">
                              {selectedOrder.subPos.map((subPo) => {
                                const currentQty =
                                  editedQtys[subPo.id] ?? subPo.allocatedQty;
                                const rowSubtotal = currentQty * subPo.unitCostIdr;
                                const isEditable =
                                  selectedOrder.agentState === "WAITING_PO_APPROVAL";

                                return (
                                  <tr key={subPo.id}>
                                    <td className="px-4 py-3">
                                      <p className="font-semibold text-[#09090b] dark:text-[#fafafa]">
                                        {subPo.workshop.name}
                                      </p>
                                      <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                                        {subPo.poNumber}, {subPo.workshop.clusterCity} (
                                        {SUB_PO_STATUS_LABEL[subPo.status] ?? subPo.status})
                                      </p>
                                    </td>
                                    <td className="px-3 py-3 font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                      QC {subPo.workshop.qcScore}
                                    </td>
                                    <td className="px-3 py-3">
                                      {isEditable ? (
                                        <div className="flex items-center gap-1.5">
                                          <label
                                            htmlFor={`qty-${subPo.id}`}
                                            className="sr-only"
                                          >
                                            Alokasi pcs untuk {subPo.workshop.name}
                                          </label>
                                          <input
                                            id={`qty-${subPo.id}`}
                                            type="number"
                                            min={1}
                                            max={subPo.workshop.availableCapacityPcs}
                                            value={currentQty}
                                            onChange={(e) => {
                                              const parsed = Number.parseInt(
                                                e.target.value,
                                                10
                                              );
                                              setEditedQtys((prev) => ({
                                                ...prev,
                                                [subPo.id]: Number.isFinite(parsed)
                                                  ? Math.max(1, parsed)
                                                  : 1,
                                              }));
                                            }}
                                            className="min-h-11 w-24 rounded-lg border border-zinc-900/20 bg-white px-2.5 font-mono text-xs font-semibold tabular-nums text-[#09090b] dark:border-white/20 dark:bg-[#09090b] dark:text-[#fafafa]"
                                          />
                                          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                                            pcs
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="font-mono text-xs font-semibold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                                          {subPo.allocatedQty.toLocaleString("id-ID")} pcs
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                                      {formatIdr(subPo.unitCostIdr)}
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                                      {formatIdr(
                                        isEditable ? rowSubtotal : subPo.subtotalIdr
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* GATE 1 ACTION BAR (Single deliberate accent moment) */}
                        {selectedOrder.agentState === "WAITING_PO_APPROVAL" ? (
                          <div className="rounded-xl border border-[#B45309]/40 bg-[#FEF3C7]/60 p-4 dark:border-[#F59E0B]/40 dark:bg-[#181510]">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                              <div className="flex-1">
                                <label
                                  htmlFor="gate1-approver"
                                  className="block text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]"
                                >
                                  Otorisasi Manusia (Gate 1): Nama PIC Brand
                                </label>
                                <input
                                  id="gate1-approver"
                                  type="text"
                                  value={approverName}
                                  onChange={(e) => setApproverName(e.target.value)}
                                  className="mt-1.5 min-h-11 w-full rounded-lg border border-zinc-900/15 bg-white px-3 text-sm text-[#09090b] dark:border-white/15 dark:bg-[#09090b] dark:text-[#fafafa] sm:max-w-xs"
                                />
                              </div>

                              <button
                                type="button"
                                disabled={approvingPo}
                                onClick={() => void handleApproveGate1()}
                                className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#B45309] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.98] disabled:opacity-60 dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
                              >
                                {approvingPo
                                  ? "Mengirim PO & Mengunci Escrow..."
                                  : `Setujui & Kirim PO ke ${selectedOrder.subPos.length} Konveksi`}
                              </button>
                            </div>
                          </div>
                        ) : null}

                        {/* IN_PRODUCTION HANDOFF CTA */}
                        {selectedOrder.agentState === "IN_PRODUCTION" ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-900/12 bg-zinc-50 p-4 dark:border-white/12 dark:bg-[#18181b]">
                            <div>
                              <p className="text-sm font-bold text-[#09090b] dark:text-[#fafafa]">
                                Produksi Berjalan di {selectedOrder.subPos.length} Konveksi
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                                Tenggat pengiriman:{" "}
                                {formatDateShort(selectedOrder.subPos[0]?.targetDueDate)}.
                                Lanjut ke Portal Konveksi untuk mengirim foto sampel ke Vision AI.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setRoleView("workshop")}
                              className="inline-flex min-h-11 items-center rounded-lg bg-[#B45309] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.98] dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
                            >
                              Buka Portal Konveksi (Kirim Foto QC)
                            </button>
                          </div>
                        ) : null}
                      </section>
                    )}
                  </div>
                ) : selectedOrder ? (
                  <div key={`workshop-${selectedOrder.id}`} className="fade-enter">
                    <PortalKonveksiPanel
                      order={selectedOrder}
                      aiConfigured={overview?.environment.aiConfigured ?? false}
                      onInspectSuccess={(updatedOrder, message) => {
                        void fetchOverview(updatedOrder.id);
                        setRoleView("brand");
                        setFeedback({ kind: "success", text: message });
                      }}
                      onSwitchToBrand={() => setRoleView("brand")}
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-zinc-900/10 bg-zinc-50 p-6 text-sm text-zinc-600 dark:border-white/10 dark:bg-[#18181b] dark:text-zinc-400">
                    Belum ada order aktif untuk Portal Konveksi.
                  </div>
                )}
              </div>
            </div>

            {/* Solid architectural Transparency Rail (right 4 cols) */}
            <div className="lg:col-span-4">
              <TransparencyRail
                order={selectedOrder}
                workshops={overview?.workshops ?? []}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
