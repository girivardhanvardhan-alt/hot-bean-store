import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "AURÉL | Jewellery for Everyone", description: "Modern unisex jewellery with an everyday edge. Rings, chains, bracelets and earrings." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html> }
