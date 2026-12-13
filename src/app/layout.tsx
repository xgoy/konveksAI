import type { Metadata } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "KonveksAI | Orkestrasi Produksi & QC Konveksi Lokal",
  description:
    "Platform kolaborasi manusia dan agen AI untuk memecah PO konveksi lokal, mengonsolidasikan bahan baku grosir, memeriksa QC visual, dan mengelola escrow.",
};

// Synchronize persisted theme class before paint to prevent theme flash on reload.
// Light mode is the default; dark mode activates only when explicitly persisted.
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("konveksai-theme-v2");if(t==="dark"){document.documentElement.classList.add("dark");}else{document.documentElement.classList.remove("dark");}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#fafafa] text-[#09090b] transition-colors duration-200 dark:bg-[#09090b] dark:text-[#fafafa]">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
