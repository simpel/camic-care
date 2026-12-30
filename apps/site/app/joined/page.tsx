import type { Metadata } from "next";
import { Page } from "../../components/page.tsx";

export const metadata: Metadata = { title: "You are on the list", description: "You are on the waiting list.", robots: { index: false } };

export default function Joined() {
  return (
    <Page>
      <h1>You're on the list</h1>
      <p>We'll email you when Camic Care is ready for you to try.</p>
    </Page>
  );
}
