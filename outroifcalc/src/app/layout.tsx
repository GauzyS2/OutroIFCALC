import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OutroIFCALC — Calculadora, Boletim SUAP e Ranking dos IRAs do IFRN",
  description: "Simule notas, média parcial, prova final com as regras oficiais do IFRN e confira o Ranking dos IRAs.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased selection:bg-emerald-500 selection:text-black">
        {children}
      </body>
    </html>
  );
}