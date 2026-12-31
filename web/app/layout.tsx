import type { Metadata } from "next";
import "./globals.css";
import "./launch.css";
import Consent from "./consent";

const url = "https://documind.hmesinovic.dev/";
const title = "DocuMind AI – Ask Questions About PDFs and Documents";
const description =
  "Search PDFs, slides and spreadsheets. Build study sets. Ask questions, read AI answers and check the original passages with source citations. Try the sample document.";
const image = new URL("preview", url).href;
export const metadata: Metadata = {
  metadataBase: new URL(url),
  title,
  description,
  alternates: { canonical: url },
  robots: {
    index: true,
    follow: true,
    googleBot: { "max-image-preview": "large" },
  },
  openGraph: {
    type: "website",
    url,
    title,
    description,
    siteName: "DocuMind AI",
    images: [
      {
        url: image,
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "DocuMind AI answers a question with a citation to a sample employee handbook.",
      },
    ],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};
const schema = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "DocuMind AI",
  url,
  description,
  image,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web",
  author: {
    "@type": "Person",
    name: "Hasan Mesinovic",
    url: "https://hmesinovic.dev/",
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.classList.toggle('dark',localStorage.dmTheme==='dark')}catch{}",
          }}
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
        {children}
        <Consent />
      </body>
    </html>
  );
}
