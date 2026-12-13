"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { GlassSurface } from "@/components/glass";
import { ThemeToggle } from "@/components/theme-toggle";
import { formatIdr } from "@/lib/format";
import type { OverviewResponse } from "@/types/konveksai";

const NAV_LINKS = [
  { href: "#alur-gate", label: "Alur Kerja" },
  { href: "#klaster", label: "Klaster" },
  { href: "#escrow", label: "Escrow" },
];

export function LandingClient() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [activeSection, setActiveSection] = useState<string>("");
  const [visibleSections, setVisibleSections] = useState<Record<string, boolean>>({});
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const response = await fetch("/api/overview", { cache: "no-store" });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            body.error ?? `Gagal memuat data (HTTP ${response.status}).`
          );
        }
        const payload = (await response.json()) as OverviewResponse;
        if (!cancelled) {
          setData(payload);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Tidak dapat terhubung ke server database lokal."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const revealNodes = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal-id]")
    );
    if (revealNodes.length === 0) return;

    const revealObserver = new IntersectionObserver(
      (entries) => {
        setVisibleSections((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const id = entry.target.getAttribute("data-reveal-id");
              if (id && !next[id]) {
                next[id] = true;
                changed = true;
              }
            }
          }
          return changed ? next : prev;
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -48px 0px" }
    );

    for (const node of revealNodes) {
      revealObserver.observe(node);
    }

    const navIds = NAV_LINKS.map((item) => item.href.slice(1));
    const navObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.target.id) {
            setActiveSection(`#${entry.target.id}`);
          }
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: 0.05 }
    );

    for (const id of navIds) {
      const el = document.getElementById(id);
      if (el) navObserver.observe(el);
    }

    return () => {
      revealObserver.disconnect();
      navObserver.disconnect();
    };
  }, []);

  function handleSectionNav(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (!href.startsWith("#")) return;
    const id = href.slice(1);
    const target = document.getElementById(id);
    if (!target) return;

    event.preventDefault();
    setMobileMenuOpen(false);
    setActiveSection(href);
    setVisibleSections((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    window.history.pushState(null, "", href);

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
  }

  function handleRetry() {
    setLoading(true);
    setError(null);
    setReloadTick((tick) => tick + 1);
  }

  const featuredOrder = data?.orders[0] ?? null;

  const clusterGroups = (data?.workshops ?? []).reduce<
    Record<
      string,
      {
        city: string;
        activeCount: number;
        capacity: number;
        avgQc: number;
        qcSum: number;
        minCost: number;
        maxCost: number;
      }
    >
  >((acc, workshop) => {
    if (!workshop.isActive) return acc;
    const entry = acc[workshop.clusterCity] ?? {
      city: workshop.clusterCity,
      activeCount: 0,
      capacity: 0,
      avgQc: 0,
      qcSum: 0,
      minCost: workshop.costPerPcsIdr,
      maxCost: workshop.costPerPcsIdr,
    };
    entry.activeCount += 1;
    entry.capacity += workshop.availableCapacityPcs;
    entry.qcSum += workshop.qcScore;
    entry.avgQc = Math.round(entry.qcSum / entry.activeCount);
    entry.minCost = Math.min(entry.minCost, workshop.costPerPcsIdr);
    entry.maxCost = Math.max(entry.maxCost, workshop.costPerPcsIdr);
    acc[workshop.clusterCity] = entry;
    return acc;
  }, {});

  const clusterList = Object.values(clusterGroups);

  return (
    <div className="min-h-screen bg-[#fafafa] text-[#09090b] transition-colors duration-200 dark:bg-[#09090b] dark:text-[#fafafa]">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-lg focus:bg-[#B45309] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white dark:focus:bg-[#F59E0B] dark:focus:text-[#09090b]"
      >
        Langsung ke konten utama
      </a>

      {/* Glass Surface 1 of 2: Fixed Floating Top Chrome Bar following scroll */}
      <header className="fixed inset-x-0 top-0 z-50 px-4 pt-3.5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <GlassSurface tier="chrome" className="rounded-xl px-4 py-2 sm:px-5">
            <div className="flex items-center justify-between gap-4">
              <Link
                href="/"
                onClick={(event) => {
                  event.preventDefault();
                  setActiveSection("");
                  setMobileMenuOpen(false);
                  window.history.pushState(null, "", "/");
                  const prefersReduced = window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                  ).matches;
                  window.scrollTo({
                    top: 0,
                    behavior: prefersReduced ? "auto" : "smooth",
                  });
                }}
                className="inline-flex min-h-11 items-center text-base font-bold tracking-tight text-[#09090b] dark:text-[#fafafa]"
              >
                KonveksAI
              </Link>

              <nav
                aria-label="Navigasi utama"
                className="hidden items-center gap-6 md:flex"
              >
                {NAV_LINKS.map((item) => {
                  const isActive = activeSection === item.href;
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "location" : undefined}
                      onClick={(event) => handleSectionNav(event, item.href)}
                      className={`relative inline-flex min-h-11 items-center text-sm font-medium transition-colors duration-200 ${
                        isActive
                          ? "text-[#09090b] dark:text-white"
                          : "text-zinc-600 hover:text-[#09090b] dark:text-zinc-400 dark:hover:text-white"
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute right-0 bottom-2 left-0 h-[2px] rounded-full bg-[#B45309] transition-opacity duration-200 dark:bg-[#F59E0B] ${
                          isActive ? "opacity-100" : "opacity-0"
                        }`}
                      />
                    </a>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2">
                <ThemeToggle />
                <Link
                  href="/workspace"
                  className="hidden min-h-11 items-center justify-center rounded-lg bg-[#09090b] px-4 text-xs font-semibold text-white transition-colors duration-200 hover:bg-zinc-800 active:scale-[0.98] dark:bg-[#fafafa] dark:text-[#09090b] dark:hover:bg-zinc-200 sm:inline-flex"
                >
                  Buka Demo
                </Link>
                <button
                  ref={menuButtonRef}
                  type="button"
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-nav-panel"
                  onClick={() => setMobileMenuOpen((open) => !open)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-zinc-900/15 bg-white/80 px-3 text-xs font-medium text-zinc-900 transition-colors duration-200 dark:border-white/15 dark:bg-zinc-900/80 dark:text-zinc-100 md:hidden"
                >
                  {mobileMenuOpen ? "Tutup" : "Menu"}
                </button>
              </div>
            </div>

            {mobileMenuOpen ? (
              <nav
                id="mobile-nav-panel"
                aria-label="Navigasi ponsel"
                className="fade-enter mt-3 flex flex-col gap-1 border-t border-zinc-900/10 pt-3 dark:border-white/10 md:hidden"
              >
                {NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(event) => handleSectionNav(event, item.href)}
                    className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-900/5 dark:text-zinc-100 dark:hover:bg-white/10"
                  >
                    {item.label}
                  </a>
                ))}
                <Link
                  href="/workspace"
                  onClick={() => setMobileMenuOpen(false)}
                  className="mt-1 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#B45309] px-4 text-sm font-semibold text-white dark:bg-[#F59E0B] dark:text-[#09090b]"
                >
                  Buka Workspace Demo
                </Link>
              </nav>
            ) : null}
          </GlassSurface>
        </div>
      </header>

      {/* Hero with monochrome editorial atelier photo + strictly 2 NyxUI glass surfaces (R-10) */}
      <section className="relative overflow-hidden border-b border-zinc-900/10 dark:border-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-atelier.jpg"
          alt=""
          aria-hidden="true"
          width={1920}
          height={1280}
          fetchPriority="high"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center grayscale-[88%] contrast-[1.12] brightness-[0.98] transition-[filter] duration-300 dark:brightness-[0.42] dark:contrast-[1.18]"
        />
        <div
          aria-hidden="true"
          className="hero-photo-scrim pointer-events-none absolute inset-0"
        />

        <div
          id="konten-utama"
          className="relative z-20 mx-auto max-w-6xl scroll-mt-24 px-4 pt-28 pb-16 sm:px-6 lg:px-8 lg:pt-36 lg:pb-24"
        >
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="fade-enter lg:col-span-6">
              <h1 className="max-w-lg text-[clamp(2.15rem,4.2vw,3.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#09090b] dark:text-[#fafafa]">
                Pecah Order Konveksi Lokal. Tetap di Bawah Kendali Anda.
              </h1>
              <p className="mt-5 max-w-md text-base leading-7 text-zinc-600 dark:text-zinc-300">
                Agen AI memetakan kapasitas klaster, menghitung diskon bahan grosir, dan
                memeriksa QC visual. Manusia memegang otorisasi akhir PO dan pencairan escrow.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/workspace"
                  className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#B45309] px-6 py-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-[#92400E] active:scale-[0.98] dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
                >
                  Buka Workspace Demo
                </Link>
                <a
                  href="#alur-gate"
                  onClick={(event) => handleSectionNav(event, "#alur-gate")}
                  className="inline-flex min-h-12 items-center justify-center rounded-lg border border-zinc-900/20 bg-white/80 px-5 py-3 text-sm font-medium text-[#09090b] transition-colors duration-200 hover:bg-white dark:border-white/20 dark:bg-zinc-900/75 dark:text-[#fafafa] dark:hover:bg-zinc-800"
                >
                  Lihat Alur 2 Gate
                </a>
              </div>
            </div>

            {/* Glass Surface 2 of 2: Live DB Hero Order Preview */}
            <div className="fade-enter lg:col-span-6">
              <GlassSurface
                tier="hero-card"
                interactive
                className="rounded-xl p-5 sm:p-6"
              >
                {loading ? (
                  <div className="space-y-3 py-6" role="status" aria-live="polite">
                    <p className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      Memuat order aktif dari PostgreSQL...
                    </p>
                    <div className="h-5 w-1/2 rounded bg-zinc-900/10 dark:bg-white/10" />
                    <div className="h-9 w-full rounded bg-zinc-900/10 dark:bg-white/10" />
                    <div className="h-9 w-full rounded bg-zinc-900/10 dark:bg-white/10" />
                  </div>
                ) : error ? (
                  <div className="space-y-3 py-4" role="alert">
                    <p className="text-sm font-semibold text-red-900 dark:text-red-300">
                      Gagal memuat data order dari database
                    </p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">{error}</p>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="inline-flex min-h-11 items-center rounded-lg border border-zinc-900/20 bg-white px-4 text-xs font-semibold text-zinc-900 dark:border-white/20 dark:bg-zinc-900 dark:text-white"
                    >
                      Coba Muat Ulang
                    </button>
                  </div>
                ) : !featuredOrder ? (
                  <div className="space-y-3 py-4">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Belum ada order aktif di database.
                    </p>
                    <Link
                      href="/workspace"
                      className="inline-flex min-h-11 items-center rounded-lg bg-[#B45309] px-4 text-xs font-semibold text-white dark:bg-[#F59E0B] dark:text-[#09090b]"
                    >
                      Masuk ke Workspace
                    </Link>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-900/10 pb-3 dark:border-white/10">
                      <span className="font-mono text-xs font-semibold tracking-wide text-[#09090b] dark:text-[#fafafa]">
                        {featuredOrder.orderCode}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                        Live PostgreSQL
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2 py-4">
                      <div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          Hemat Group Buying Kain
                        </p>
                        <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                          {formatIdr(featuredOrder.bulkSavingsIdr)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">
                          Estimasi ({featuredOrder.totalQty.toLocaleString("id-ID")} pcs)
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                          {formatIdr(featuredOrder.estimatedTotalIdr)}
                        </p>
                      </div>
                    </div>

                    <ul className="divide-y divide-zinc-900/10 border-t border-zinc-900/10 dark:divide-white/10 dark:border-white/10">
                      {featuredOrder.subPos.map((subPo) => (
                        <li
                          key={subPo.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                        >
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {subPo.workshop.name}
                            <span className="ml-1.5 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                              {subPo.workshop.clusterCity}
                            </span>
                          </span>
                          <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                            <span className="font-semibold text-[#09090b] dark:text-[#fafafa]">
                              {subPo.allocatedQty.toLocaleString("id-ID")} pcs
                            </span>
                            <span className="rounded-md border border-zinc-900/12 px-2 py-0.5 text-zinc-700 dark:border-white/12 dark:text-zinc-300">
                              QC {subPo.workshop.qcScore}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#B45309]/30 bg-[#FEF3C7]/85 px-3.5 py-2.5 dark:border-[#F59E0B]/35 dark:bg-[#181510]">
                      <span className="text-xs font-semibold text-[#92400E] dark:text-[#FBBF24]">
                        {featuredOrder.agentState === "WAITING_PO_APPROVAL"
                          ? "Gate 1: Menunggu Persetujuan Manusia"
                          : featuredOrder.agentState === "WAITING_QC_APPROVAL"
                            ? "Gate 2: Menunggu Validasi QC"
                            : featuredOrder.agentState === "COMPLETED"
                              ? "Selesai: Seluruh Escrow Cair"
                              : "Produksi Berjalan"}
                      </span>
                      <Link
                        href="/workspace"
                        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#B45309] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#92400E] dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24]"
                      >
                        {featuredOrder.agentState === "WAITING_PO_APPROVAL"
                          ? "Setujui PO"
                          : "Buka Order"}
                      </Link>
                    </div>
                  </div>
                )}
              </GlassSurface>
            </div>
          </div>
        </div>
      </section>

      {/* Solid architectural sections below the fold: zero glass bloat, varied editorial rhythm */}
      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:px-8">
        {/* Section 2: Asymmetric Editorial Split Ledger */}
        <section
          id="alur-gate"
          data-reveal-id="alur-gate"
          data-visible={visibleSections["alur-gate"] ? "true" : "false"}
          className="reveal-section scroll-mt-24 grid grid-cols-1 gap-8 py-16 lg:grid-cols-12 lg:gap-12 lg:py-24"
        >
          <div className="lg:col-span-4">
            <h2 className="text-2xl font-bold tracking-tight text-[#09090b] dark:text-[#fafafa] sm:text-3xl">
              Dua Gerbang Kendali Manusia
            </h2>
            <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Agen AI memanggil database, menghitung kebutuhan kain grosir secara deterministik,
              dan memeriksa foto QC. Dua aksi yang mengikat kontrak dan dana tetap terkunci
              hingga disetujui manusia.
            </p>
          </div>

          <div className="divide-y divide-zinc-900/10 border-t border-b border-zinc-900/10 dark:divide-white/10 dark:border-white/10 lg:col-span-8">
            <article className="py-6 first:pt-0 lg:first:pt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold text-[#09090b] dark:text-[#fafafa]">
                  01. Otorisasi Split PO &amp; Konsolidasi Bahan
                </h3>
                <span className="font-mono text-xs font-medium text-[#92400E] dark:text-[#FBBF24]">
                  WAITING_PO_APPROVAL
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Agen memanggil{" "}
                <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">
                  query_workshops
                </code>{" "}
                dan{" "}
                <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">
                  calculate_bom_and_split
                </code>{" "}
                untuk menyusun draf pecahan Sub-PO serta menghitung selisih harga eceran terhadap
                grosir. Eksekusi berhenti sebelum{" "}
                <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">
                  dispatch_po_and_lock_escrow
                </code>{" "}
                sehingga PIC brand dapat mengubah alokasi unit terlebih dahulu.
              </p>
            </article>

            <article className="py-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold text-[#09090b] dark:text-[#fafafa]">
                  02. Inspeksi Vision QC &amp; Pencairan Termin 2
                </h3>
                <span className="font-mono text-xs font-medium text-[#92400E] dark:text-[#FBBF24]">
                  WAITING_QC_APPROVAL
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Konveksi mengunggah foto sampel hasil produksi di Portal Konveksi. Agen
                menjalankan{" "}
                <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">
                  inspect_qc_image
                </code>{" "}
                dengan Gemini 4 Hydrogen Vision untuk memeriksa kesesuaian warna, jahitan, dan
                kebersihan kain, lalu berhenti menunggu keputusan PIC QC untuk melunasi atau
                menahan dana melalui{" "}
                <code className="font-mono text-xs text-zinc-900 dark:text-zinc-200">
                  finalize_qc_and_escrow
                </code>
                .
              </p>
            </article>
          </div>
        </section>

        {/* Section 3: Clean Swiss Data Table of Live PostgreSQL Clusters */}
        <section
          id="klaster"
          data-reveal-id="klaster"
          data-visible={visibleSections["klaster"] ? "true" : "false"}
          className="reveal-section scroll-mt-24 border-t border-zinc-900/10 py-16 dark:border-white/10 lg:py-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#09090b] dark:text-[#fafafa] sm:text-3xl">
                Klaster Konveksi Terdaftar
              </h2>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                Data sintetis kapasitas dan skor QC yang dibaca langsung oleh agen dari
                PostgreSQL.
              </p>
            </div>
            <Link
              href="/workspace"
              className="inline-flex min-h-11 items-center rounded-lg border border-zinc-900/15 bg-white px-4 text-xs font-semibold text-[#09090b] transition-colors hover:bg-zinc-100 dark:border-white/15 dark:bg-[#111113] dark:text-[#fafafa] dark:hover:bg-zinc-800"
            >
              Kelola di Workspace
            </Link>
          </div>

          <div className="mt-8 overflow-x-auto rounded-xl border border-zinc-900/10 bg-white dark:border-white/10 dark:bg-[#111113]">
            {loading ? (
              <p className="p-6 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                Memuat kapasitas klaster...
              </p>
            ) : clusterList.length === 0 ? (
              <p className="p-6 text-sm text-zinc-600 dark:text-zinc-400">
                Data klaster belum tersedia. Muat ulang atau jalankan seed database.
              </p>
            ) : (
              <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-zinc-900/10 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400">
                    <th className="px-5 py-3.5 font-medium">Kota Klaster</th>
                    <th className="px-4 py-3.5 text-right font-medium">Unit Aktif</th>
                    <th className="px-4 py-3.5 text-right font-medium">Kapasitas Tersedia</th>
                    <th className="px-4 py-3.5 text-right font-medium">Rata-rata QC</th>
                    <th className="px-5 py-3.5 text-right font-medium">Rentang Ongkos Jahit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900/10 dark:divide-white/10">
                  {clusterList.map((cluster) => (
                    <tr key={cluster.city}>
                      <td className="px-5 py-4 font-semibold text-[#09090b] dark:text-[#fafafa]">
                        {cluster.city}
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                        {cluster.activeCount} konveksi
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-xs font-semibold tabular-nums text-[#09090b] dark:text-[#fafafa]">
                        {cluster.capacity.toLocaleString("id-ID")} pcs
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                        {cluster.avgQc}/100
                      </td>
                      <td className="px-5 py-4 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                        {formatIdr(cluster.minCost)} - {formatIdr(cluster.maxCost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Section 4: Clean Operational Escrow Specification & Launch */}
        <section
          id="escrow"
          data-reveal-id="escrow"
          data-visible={visibleSections["escrow"] ? "true" : "false"}
          className="reveal-section scroll-mt-24 border-t border-zinc-900/10 pt-16 dark:border-white/10 lg:pt-20"
        >
          <div className="grid grid-cols-1 items-center gap-8 rounded-xl border border-zinc-900/10 bg-white p-6 dark:border-white/10 dark:bg-[#111113] sm:p-8 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <h2 className="text-xl font-bold tracking-tight text-[#09090b] dark:text-[#fafafa] sm:text-2xl">
                Skema Escrow 50/50 Berbasis Persetujuan
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                Termin 1 (50%) cair saat Gate 1 disetujui untuk pengadaan kain grosir dan
                pemotongan, sehingga konveksi tidak membutuhkan agunan fisik. Termin 2 (50%)
                baru cair setelah foto produksi lulus pengecekan Vision AI dan validasi akhir
                PIC QC pada Gate 2.
              </p>
            </div>
            <div className="flex flex-col gap-2 lg:col-span-4 lg:items-end">
              <Link
                href="/workspace"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#B45309] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#92400E] active:scale-[0.98] dark:bg-[#F59E0B] dark:text-[#09090b] dark:hover:bg-[#FBBF24] lg:w-auto"
              >
                Buka Workspace Demo
              </Link>
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                Tanpa login, data sintetis penuh
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-900/10 px-4 py-8 text-xs text-zinc-500 dark:border-white/10 dark:text-zinc-400 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <p>
            <strong className="font-semibold text-[#09090b] dark:text-zinc-200">
              KonveksAI
            </strong>{" "}
            / Tech League 2026 (GDGoC IPB University). Seluruh data konveksi dan transaksi pada
            demo bersifat sintetis.
          </p>
          <div className="flex items-center gap-5">
            <Link
              href="/workspace"
              className="font-medium text-zinc-700 hover:text-[#09090b] dark:text-zinc-300 dark:hover:text-white"
            >
              Workspace
            </Link>
            <a
              href="#alur-gate"
              onClick={(event) => handleSectionNav(event, "#alur-gate")}
              className="font-medium text-zinc-700 transition-colors hover:text-[#09090b] dark:text-zinc-300 dark:hover:text-white"
            >
              Alur Kerja
            </a>
            <a
              href="#klaster"
              onClick={(event) => handleSectionNav(event, "#klaster")}
              className="font-medium text-zinc-700 transition-colors hover:text-[#09090b] dark:text-zinc-300 dark:hover:text-white"
            >
              Klaster
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
