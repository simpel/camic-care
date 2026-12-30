import type { Metadata } from "next";
import { Page } from "../../components/page.tsx";

export const metadata: Metadata = { title: "Support", description: "How to reach us." };

export default function Support() {
  return (
    <Page>
      <h1>Support</h1>
      <p>Write to <a href="mailto:joel@camic.app">joel@camic.app</a>. A person reads it.</p>
      <h2>If someone is in danger</h2>
      <p>Don't wait for an answer from us. Call your local emergency number: 999 in the UK, 911 in the US, 112 in Sweden.</p>
      <p>To talk to someone about suicide, self-harm or violence, find a line in your country at <a href="https://findahelpline.com">findahelpline.com</a>.</p>
    </Page>
  );
}
