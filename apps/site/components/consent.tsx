"use client";

import { useEffect, useRef, useState } from "react";
import { STATS } from "../lib/stats.ts";

const KEY = "statistics";
const YEAR = 365 * 24 * 60 * 60 * 1000;

/** What they answered, or null when they haven't, or did so more than a year ago. */
function saved(): "yes" | "no" | null {
  try {
    const { answer, at } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { answer?: unknown; at?: unknown };
    return (answer === "yes" || answer === "no") && typeof at === "number" && Date.now() - at < YEAR ? answer : null;
  } catch {
    return null;
  }
}

function load() {
  for (const file of ["script.js", "recorder.js"]) {
    const script = document.createElement("script");
    script.src = `${STATS.origin}/${file}`;
    // In this order: the recorder waits for the session that the first one starts.
    script.async = false;
    Object.assign(script.dataset, { websiteId: STATS.website, domains: STATS.domain, excludeSearch: "true" });
    document.head.append(script);
  }
}

/** Asks before any statistics are collected. Nothing is loaded from the statistics server until the answer is yes. */
export function Consent() {
  const [asking, setAsking] = useState(false);
  const loaded = useRef(false);
  const start = () => {
    if (!loaded.current) load();
    loaded.current = true;
  };

  useEffect(() => {
    const answer = saved();
    if (answer === "yes") start();
    // The server can't know the answer, so the question can only show up after the first render.
    if (!answer) setAsking(true);
  }, []);

  function answer(choice: "yes" | "no") {
    try {
      localStorage.setItem(KEY, JSON.stringify({ answer: choice, at: Date.now() }));
    } catch {
      // Storage is off: the answer holds for this page, and we ask again on the next.
    }
    setAsking(false);
    if (choice === "yes") start();
    // A script that runs can't be stopped, so the page starts over without it.
    else if (loaded.current) location.reload();
  }

  return (
    <>
      <button type="button" className="link" onClick={() => setAsking(true)}>
        Cookies and statistics
      </button>
      {asking && (
        <section className="consent" aria-labelledby="consent">
          <h2 id="consent">May we see how the website is used?</h2>
          <p>
            We'd like to count visits and record how pages are used, so we can make them better. What you type is never recorded. If you say no, nothing is
            collected. <a href="/privacy">Privacy</a>
          </p>
          <div className="row">
            <button type="button" onClick={() => answer("yes")}>
              Yes, that's fine
            </button>
            <button type="button" onClick={() => answer("no")}>
              No thanks
            </button>
          </div>
        </section>
      )}
    </>
  );
}
