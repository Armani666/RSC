import "./globals.css";
import type { Metadata } from "next";
import { Footer, Header } from "@/components/site";

export const metadata: Metadata = {
  title: { default: "Suerte Clara · Rifas digitales", template: "%s · Suerte Clara" },
  description: "Explora rifas digitales, elige tus números y verifica tu boleto en Suerte Clara.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es-MX">
    <body>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header />
      <main id="contenido">{children}</main>
      <Footer />
    </body>
  </html>;
}
