import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LanguageProvider } from "@/components/Language";
import { biographies, profile } from "@/data/profile";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: `${profile.name} · ${profile.nameZh}`,
  description: `${biographies.en.role}. ${biographies.en.research}`,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-CN"
      className={`${geistSans.variable} antialiased`}
      data-theme="day"
      suppressHydrationWarning
    >
      <head>
        {/* Apply a saved preference before the first paint of the static export. */}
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
