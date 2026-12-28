/** Columns by month: one colour, the value above each column. */
export function MonthChart({ title, hint, months, labels }) {
  const max = Math.max(...months.map((item) => item.total), 1);

  return (
    <article className="panel report-card report-card--wide">
      <div>
        <h3>{title}</h3>
        <p className="muted-text">{hint}</p>
      </div>
      {months.length ? (
        <ol className="report-months">
          {months.map(({ month, total }, index) => {
            const [year, number] = month.split("-");
            const name = labels.months[Number(number) - 1];
            return (
              <li key={month} title={`${name} ${year}: ${total}`}>
                <strong>{total}</strong>
                <span className="report-months__track" aria-hidden="true">
                  <i style={{ height: `${(total / max) * 100}%` }} />
                </span>
                <span>{name}</span>
                <small>{index === 0 || number === "01" ? year : ""}</small>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="muted-text">{labels.noData}</p>
      )}
    </article>
  );
}

/** Horizontal bars, the largest first: entries are [label, value]. */
export function BarChart({ title, hint, entries, labels }) {
  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const max = Math.max(...sorted.map(([, value]) => value), 1);

  return (
    <article className="panel report-card">
      <div>
        <h3>{title}</h3>
        {hint ? <p className="muted-text">{hint}</p> : null}
      </div>
      {sorted.length ? (
        <ul className="report-bars">
          {sorted.map(([label, value]) => (
            <li className="report-bar" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
              <div aria-hidden="true">
                <i style={{ width: `${(value / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted-text">{labels.noData}</p>
      )}
    </article>
  );
}

/** How many requests the director decided within the deadline. */
export function ReviewCard({ review, labels }) {
  const averageDays =
    review.averageDays !== null && review.averageDays < 1
      ? labels.lessThanDay
      : `${String(review.averageDays).replace(".", ",")} ${labels.days}`;

  return (
    <article className="panel report-card report-review">
      <div>
        <h3>{labels.review}</h3>
        <p className="muted-text">{labels.reviewHint(review.limitWorkingDays)}</p>
      </div>
      {review.decided ? (
        <div>
          <p className="report-review__share">
            <strong>{review.onTimePercent}%</strong> {labels.onTime}
          </p>
          <div className="report-review__meter" aria-hidden="true">
            <i style={{ width: `${review.onTimePercent}%` }} />
          </div>
        </div>
      ) : (
        <p className="muted-text">{labels.noDecisions}</p>
      )}
      <dl>
        {review.decided ? (
          <>
            <dt>{labels.decided}</dt>
            <dd>{review.decided}</dd>
            <dt>{labels.averageDays}</dt>
            <dd>{averageDays}</dd>
          </>
        ) : null}
        <dt>{labels.overdueNow}</dt>
        <dd className={review.overdueNow ? "is-overdue" : ""}>{review.overdueNow}</dd>
      </dl>
    </article>
  );
}
