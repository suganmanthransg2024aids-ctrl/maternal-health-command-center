export default function SaveError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs font-semibold px-3 py-2 rounded-lg"
      style={{ background: 'var(--ccmc-pill-critical-bg)', color: 'var(--ccmc-pill-critical-text)' }}>
      {message}
    </p>
  );
}
