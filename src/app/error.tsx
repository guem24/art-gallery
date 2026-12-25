"use client";

import Link from "next/link";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <main className="message">
      <h1 className="font-display">This room is closed for a moment</h1>
      <p>Something went wrong while opening it. Trying again usually helps.</p>
      <div className="entrance-actions">
        <button className="btn primary" onClick={reset}>Try again</button>
        <Link className="btn" href="/timeline">Back to the timeline</Link>
      </div>
    </main>
  );
}
