import type { Metadata } from "next";
import { JoinForm, Page } from "../components/page.tsx";

export const metadata: Metadata = { description: "An iPhone app for parents of teenagers. Join the waiting list." };

export default function Front() {
  return (
    <Page front>
      <h1>For the evening after the argument</h1>
      <p>Camic Care is an iPhone app for parents of teenagers. You tell it what happened. It helps you look at it from another angle, and pick one small thing to do next.</p>
      <p className="talk">She slammed the door when I asked about school. I shouted. Now I don't know how to start again.</p>
      <p>It's built on published, tested methods, and shows you where each one comes from. You talk to an AI, not to a person. It doesn't diagnose anyone, and it doesn't replace a doctor or a counsellor.</p>
      <p>We're building it now.</p>
      <JoinForm />
    </Page>
  );
}
