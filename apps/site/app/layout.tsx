import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import "./style.css";

export const metadata: Metadata = {
  title: { default: "Camic Care: for parents of teenagers", template: "%s · Camic Care" },
  icons: "/symbol.png",
};

export default async function Layout({ children }: { children: ReactNode }) {
  // Makes every page render per request, which the nonce in proxy.ts needs.
  await headers();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
