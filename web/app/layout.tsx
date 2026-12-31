import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title:"DocuMind AI — Document intelligence", description:"Search, organize and ask questions about your documents." };
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
