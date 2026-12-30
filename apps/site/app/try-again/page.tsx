import type { Metadata } from "next";
import { JoinForm, Page } from "../../components/page.tsx";

export const metadata: Metadata = { title: "Try again", description: "That did not work.", robots: { index: false } };

export default function TryAgain() {
  return (
    <Page>
      <h1>That didn't work</h1>
      <p>Check the address and try again. If you've already tried a few times, wait ten minutes.</p>
      <JoinForm />
    </Page>
  );
}
