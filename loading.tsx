export default function Loading() {
  return (
    <div
      className="workspace-loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="loading-label">
        <i />
        Loading workspace
      </span>
      <div className="skeleton skeleton-heading" />
      <div className="skeleton skeleton-subtitle" />
      <div className="skeleton skeleton-banner" />
      <div className="skeleton-grid">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
      <span className="sr-only">Loading your requested page…</span>
    </div>
  );
}
