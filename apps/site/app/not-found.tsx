import type { Metadata } from "next";
import { Page } from "../components/page.tsx";

export const metadata: Metadata = { title: "Page not found", description: "Page not found." };

export default function NotFound() {
  return (
    <Page>
      <h1>There's nothing here</h1>
      <p><a href="/">Go to the start page</a></p>
    </Page>
  );
}
