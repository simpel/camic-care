import type { Metadata } from "next";
import { Page } from "../../components/page.tsx";

export const metadata: Metadata = { title: "Privacy", description: "What we save when you join the waiting list." };

export default function Privacy() {
  return (
    <Page>
      <h1>Privacy</h1>
      <p className="note">30 December 2026. This is about the website and the waiting list. The app will have its own policy before anyone can use it.</p>
      <h2>What we save</h2>
      <p>If you join the waiting list: your email address and when you joined. We use it to tell you that you're on the list and to invite you when the app is ready, because you asked us to (your consent). Nothing else.</p>
      <p>To stop abuse, our server uses your IP address for ten minutes to count how often the form is sent. It isn't saved with your email.</p>
      <p>The website has no ads, and we don't follow you to other websites.</p>
      <h2>Statistics, if you say yes</h2>
      <p>We ask first. Until you say yes, nothing is collected. If you do, we count your visit: which pages you open, which website you came from, your browser, screen size, language and country. Some visits are also recorded, so we can play back how someone moved, clicked and scrolled. What you type is never recorded, and your IP address isn't saved.</p>
      <p>This is how we find out what works on the website. The statistics run on our own server and aren't shared with anyone. We keep them for as long as they help us improve the website.</p>
      <p>Your answer is saved in your browser for a year, and then we ask again. You can change it at any time under "Cookies and statistics" at the bottom of every page.</p>
      <h2>Who handles it</h2>
      <p>Joel Sandén in Sweden runs Camic Care and is responsible for your data. It's stored on servers from Hetzner, and Resend sends our emails. We don't sell it or give it to anyone else.</p>
      <h2>How long</h2>
      <p>Until you ask us to remove it, or until everyone on the list has been invited.</p>
      <h2>Your rights</h2>
      <p>You can ask to see, correct or delete what we have, and take back your consent at any time. Write to <a href="mailto:joel@camic.app">joel@camic.app</a>. If you think we handle your data wrongly, you can complain to the Swedish authority <a href="https://www.imy.se">IMY</a> or the one where you live.</p>
    </Page>
  );
}
