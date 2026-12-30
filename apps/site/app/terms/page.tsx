import type { Metadata } from "next";
import { Page } from "../../components/page.tsx";

export const metadata: Metadata = { title: "Terms", description: "Terms for the website and the waiting list." };

export default function Terms() {
  return (
    <Page>
      <h1>Terms</h1>
      <p className="note">29 December 2026. These cover the website and the waiting list. The app will have its own terms.</p>
      <p>Joining the waiting list is free and doesn't commit you to anything. It isn't a promise that the app will be released, when, or in your country.</p>
      <p>Nothing on this website is medical advice. If you're worried about someone's health, talk to a doctor. In an emergency, call your local emergency number.</p>
      <p>Camic Care is run by Joel Sandén in Sweden, and Swedish law applies. You keep any rights you have as a consumer where you live.</p>
    </Page>
  );
}
