"use client";
import Link from "next/link";
import { RefreshCw, CloudOff, ArrowLeft } from "lucide-react";
export default function ErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="page-state-card" role="alert">
      <span className="state-art">
        <CloudOff size={28} strokeWidth={1.5} />
      </span>
      <div className="eyebrow">CONNECTION INTERRUPTED</div>
      <h1>This page couldn’t be loaded.</h1>
      <p>Try loading it again. If the issue continues, contact support.</p>
      <div>
        <button className="button primary" onClick={reset}>
          <RefreshCw size={14} />
          Try again
        </button>
        <Link className="button secondary" href="/contact">
          Contact support
        </Link>
      </div>
    </section>
  );
}
