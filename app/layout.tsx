import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono/latin-500.css";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LanguageProvider } from "@/components/Language";
import { biographies, profile } from "@/data/profile";
import "./globals.css";

export const metadata: Metadata = {
  title: `${profile.name} · ${profile.nameZh}`,
  description: `${biographies.en.role}. ${biographies.en.research}`,
  openGraph: {
    title: `${profile.name} · ${profile.nameZh}`,
    description: biographies.en.role,
    images: [{ url: "https://tianruidai.github.io" + profile.photo, alt: profile.name }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" data-theme="day" className="antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("theme")==="night")document.documentElement.dataset.theme="night"}catch{}`,
          }}
        />
      </head>
      <body className="site-body">
        <LanguageProvider>
          <Header />
          {children}
          <Footer />
        </LanguageProvider>
      </body>
    </html>
  );
}
