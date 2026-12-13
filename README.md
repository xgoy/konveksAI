# KonveksAI

**Agentic Production & QC Orchestrator untuk Klaster Konveksi Lokal**

KonveksAI adalah aplikasi web kolaborasi manusia dan agen AI (*Human-in-the-Loop*) yang membantu brand pakaian lokal memecah pesanan produksi besar ke jaringan konveksi lokal secara terukur, mengonsolidasikan pembelian bahan baku grosir (*group buying*), melakukan inspeksi kualitas visual berbasis AI, serta mengelola pencairan *escrow* secara transparan.

> Dikembangkan untuk **Tech League 2026 (GDGoC IPB University)** cabang **Software Development** bertema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

---

## Key Features

1. **Autonomous Production Planning (`query_workshops`, `calculate_bom_and_split`, `propose_production_plan`)**: Memecah instruksi produksi tingkat tinggi menjadi analisis BOM, perhitungan diskon grosir bahan baku secara deterministik, dan pembagian Sub-PO ke beberapa konveksi lokal.
2. **Human-in-the-Loop Approval Gate 1 (Otorisasi PO & Escrow)**: Agen berhenti pada status `WAITING_PO_APPROVAL` agar pengguna dapat meninjau atau mengubah alokasi unit sebelum PO dikirim melalui *webhook* eksternal dan dana dikunci di `escrow_ledger`.
3. **Multimodal Vision Quality Control (`inspect_qc_image`)**: Menganalisis foto sampel hasil produksi dari portal konveksi terhadap daftar periksa spesifikasi pesanan untuk menghasilkan rekomendasi `RECOMMEND_PASS` atau `RECOMMEND_REWORK`.
4. **Human-in-the-Loop Approval Gate 2 (Validasi QC & Pencairan Termin)**: Keputusan akhir persetujuan QC atau permintaan revisi (*rework*) berada sepenuhnya di tangan manusia sebelum agen mengeksekusi pencairan saldo *escrow* dan memperbarui skor reputasi konveksi.
5. **Live Agent Trace**: Seluruh pemanggilan *tool* dan status jeda persetujuan terekam di tabel `agent_steps` untuk audit dan transparansi proses.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript 5
- **Styling**: Tailwind CSS 4
- **Database & ORM**: PostgreSQL (Supabase / Neon / lokal) + Prisma ORM 7 (`@prisma/adapter-pg` + `pg`)
- **AI Engine**: Google GenAI SDK (`@google/genai` Interactions API) dengan model `gemini-4-hydrogen` (Function Calling & Vision)
- **Schema Validation**: Zod 4
- **External Actions**: Telegram Bot API / Discord Webhook

---

## System Prerequisites

- Node.js `>= 20.x` (diuji pada Node.js `v26.13.1`)
- npm `>= 10.x`
- Instance PostgreSQL aktif (Supabase, Neon, atau PostgreSQL lokal)
- Google Gemini API Key (`GEMINI_API_KEY`)

---

## Environment Variables

Salin `.env.example` menjadi `.env` lalu lengkapi nilainya:

| Variabel | Wajib | Keterangan |
| :--- | :---: | :--- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL |
| `GEMINI_API_KEY` | Ya | API key Google Gemini untuk `@google/genai` |
| `GEMINI_MODEL` | Tidak | Default `gemini-4-hydrogen` |
| `TELEGRAM_BOT_TOKEN` | Tidak | Token bot untuk pengiriman notifikasi PO via Telegram |
| `TELEGRAM_CHAT_ID` | Tidak | Chat/grup tujuan notifikasi PO |
| `DISCORD_WEBHOOK_URL` | Tidak | Alternatif webhook notifikasi PO via Discord |
| `NEXT_PUBLIC_SUPABASE_URL` | Tidak | URL proyek Supabase untuk penyimpanan foto QC |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Tidak | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Tidak | Service role key Supabase (server-side) |

---

## Getting Started

1. **Instal dependensi**
   ```bash
   npm install
   ```

2. **Konfigurasi environment**
   ```bash
   cp .env.example .env
   ```
   Isi `DATABASE_URL` dan `GEMINI_API_KEY` di `.env`.

3. **Sinkronisasi skema database & generate Prisma Client**
   ```bash
   npm run db:generate
   npm run db:push
   ```

4. **Isi data sintetis awal (12 konveksi, 6 bahan baku, 1 demo order)**
   ```bash
   npm run db:seed
   ```

5. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

---

## Usage Example

Contoh alur *end-to-end* yang didukung oleh skema dan kontrak agen:

1. Pengguna memasukkan instruksi produksi: *"Produksi 1.200 kemeja linen oversized warna sage green, deadline 18 hari, budget maksimal Rp115.000.000."*
2. Agen mengeksekusi `query_workshops` -> `calculate_bom_and_split` -> `propose_production_plan`, lalu berhenti di **Gate 1 (`WAITING_PO_APPROVAL`)**.
3. Pengguna menyetujui alokasi 3 Sub-PO (`WS-BDG-01`, `WS-BDG-02`, `WS-SLO-01`); agen menjalankan `dispatch_po_and_lock_escrow` dan mengirim notifikasi *webhook*.
4. Konveksi mengunggah foto hasil jahitan; agen memanggil `inspect_qc_image` dan berhenti di **Gate 2 (`WAITING_QC_APPROVAL`)**.
5. Pengguna mengonfirmasi hasil QC; agen menjalankan `finalize_qc_and_escrow` untuk mencairkan termin *escrow* atau menahannya untuk *rework*.

---

## Demo Credentials

Seluruh data pada lingkungan demo menggunakan **data sintetis/fiktif** (tanpa data pribadi nyata).

- **Live Deployment**: https://konveks-ai.vercel.app (Landing) dan https://konveks-ai.vercel.app/workspace (Interactive Workspace)
- **Repository Publik**: https://github.com/xgoy/konveksAI
- **Mode Akses Demo**: 1-Click Demo Mode (tanpa login manual, siap dipakai langsung oleh juri; tersedia tombol **Reset Demo** untuk memulihkan kondisi awal kapan saja).
- **Pre-seeded Demo Order**: `ORD-DEMO-2026-001` (`Sora Wear Lokal (Demo)`, status `WAITING_PO_APPROVAL`)

---

## License & Acknowledgments

- **Lisensi**: MIT License (disesuaikan kembali pada rilis final tim).
- **Deklarasi Alat Bantu AI**: Pengembangan awal struktur proyek, perancangan skema, dokumentasi, dan *debugging* dibantu menggunakan alat bantu AI sesuai ketentuan orisinalitas Tech League 2026 (wajib dicantumkan kembali pada Surat Pernyataan Orisinalitas dan Pitch Deck tim).
- **Pustaka Pihak Ketiga**: Next.js, React, Tailwind CSS, Prisma ORM, PostgreSQL `pg`, Google GenAI SDK (`@google/genai`), dan Zod.
- **Aset Foto**: Foto latar *hero* (`public/images/hero-atelier.jpg`) oleh Helen Michielin di Unsplash (`https://unsplash.com/photos/sewing-supplies-are-arranged-on-fabric-Q80f8Gq_Jdg`, Unsplash License).
