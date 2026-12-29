/** Shows where the reader is in a long list, so no row is ever cut off silently. */
export default function Pager({ page, perPage, total, onPage }) {
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / perPage));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
      style={{ borderTop: '1px solid var(--ccmc-border)', color: 'var(--ccmc-text-hint)' }}>
      <span role="status" className="tabular-nums">
        {((page - 1) * perPage + 1).toLocaleString()} to {Math.min(page * perPage, total).toLocaleString()} of {total.toLocaleString()}
      </span>
      {pages > 1 && (
        <span className="flex items-center gap-3">
          <button className="btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
          <span className="tabular-nums">Page {page} of {pages}</span>
          <button className="btn-ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
        </span>
      )}
    </div>
  );
}
