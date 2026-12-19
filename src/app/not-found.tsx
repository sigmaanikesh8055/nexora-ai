import Link from "next/link";
import { Compass, ArrowLeft } from "lucide-react";
export default function NotFound() {
  return (
    <section className="page-state-card not-found">
      <span className="state-art">
        <Compass size={30} strokeWidth={1.4} />
      </span>
      <div className="eyebrow">PAGE UNAVAILABLE</div>
      <h1>This page isn’t available.</h1>
      <p>
        Check the address or return to the platform. Some pages require a
        workspace account with the right permissions.
      </p>
      <div>
        <Link className="button primary" href="/">
          <ArrowLeft size={14} />
          Back to Nexora
        </Link>
        <Link href="/contact" className="button secondary">
          Get help
        </Link>
      </div>
    </section>
  );
}
