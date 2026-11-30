function Bar({ width = "100%", height = 12, className = "" }) {
  return <span className={`skeleton ${className}`} style={{ width, height }} />;
}

function Row() {
  return (
    <div className="skeleton-row">
      <Bar className="skeleton--circle" width={36} height={36} />
      <div className="skeleton-row__text">
        <Bar width="45%" height={13} />
        <Bar width="75%" height={11} />
      </div>
      <Bar className="skeleton--pill" width={84} height={24} />
    </div>
  );
}

/**
 * Grey placeholders shaped like the content that is loading.
 * variant: "dashboard" (header, stat cards, two panels), "list" (cards) or "table" (rows).
 */
export function PageSkeleton({ variant = "list", rows = 5, label }) {
  const list = Array.from({ length: rows }, (_, index) => <Row key={index} />);

  return (
    <div className={`page-skeleton page-skeleton--${variant}`} role="status" aria-busy="true">
      <span className="visually-hidden">{label}</span>
      {variant === "dashboard" ? (
        <>
          <div className="skeleton-header">
            <Bar width="38%" height={28} />
            <Bar width="24%" height={14} />
          </div>
          <div className="skeleton-cards">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="skeleton-card" key={index}>
                <Bar width={40} height={40} className="skeleton--rounded" />
                <Bar width="55%" height={12} />
                <Bar width="35%" height={26} />
              </div>
            ))}
          </div>
          <div className="skeleton-panels">
            <div className="skeleton-panel">{list.slice(0, 4)}</div>
            <div className="skeleton-panel">{list.slice(0, 4)}</div>
          </div>
        </>
      ) : (
        <div className="skeleton-panel">{list}</div>
      )}
    </div>
  );
}
