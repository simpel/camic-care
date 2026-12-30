import type { ReactNode } from "react";
import { Consent } from "./consent.tsx";

export const Brand = ({ href = "/" }: { href?: string }) => (
  <a href={href} className="brand">
    <img src="/symbol.png" alt="" width={32} height={32} />
    Camic Care
  </a>
);

/** Every public page. The admin has a layout of its own, without statistics. */
export const Page = ({ children, front = false }: { children: ReactNode; front?: boolean }) => (
  <div className={front ? undefined : "text"}>
    <header>
      <Brand />
    </header>
    <main>{children}</main>
    <footer>
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a href="/support">Support</a>
      <Consent />
    </footer>
  </div>
);

export const JoinForm = () => (
  <>
    {/* rr-block keeps the form out of Umami's recordings, whatever is set there. */}
    <form action="/waitlist" method="post" className="join rr-block">
      <label htmlFor="email">Your email</label>
      <div className="row">
        <input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
        <button>Join the waiting list</button>
      </div>
    </form>
    <p className="note">
      You'll get a confirmation now, and an invitation when it's ready. <a href="/privacy">Privacy</a>
    </p>
  </>
);
