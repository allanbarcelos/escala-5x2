// A week grid with two rest days.
export default function BrandMark({ size = 32 }) {
  const cells = [0, 1, 2, 3, 4, 5, 6];
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false" className="shrink-0 text-brand">
      <rect width="32" height="32" rx="8" fill="currentColor" />
      {cells.map((i) => (
        <rect key={i} x={4 + i * 3.5} y={i < 5 ? 10 : 16} width="2.5" height={i < 5 ? 14 : 8} rx="1" fill="var(--app-surface)" opacity={i < 5 ? 1 : 0.45} />
      ))}
    </svg>
  );
}
