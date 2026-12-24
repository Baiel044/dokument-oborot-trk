const BALLS = [
  [-14, -108, "#ef4444"],
  [12, -88, "#3b82f6"],
  [-24, -68, "#f59e0b"],
  [24, -50, "#ef4444"],
  [-4, -48, "#ec4899"],
  [-36, -24, "#3b82f6"],
  [2, -18, "#f59e0b"],
  [36, -20, "#ef4444"],
];

export function ChristmasTree({ className = "" }) {
  return (
    <svg className={`holiday-tree ${className}`} viewBox="-66 -174 132 176" aria-hidden="true">
      <rect x="-7" y="-12" width="14" height="14" fill="#78350f" />
      <path d="M0-150L38-98H20L52-54H28L64-10H-64L-28-54H-52L-20-98H-38Z" fill="#15803d" />
      <path d="M0-150L38-98H20L52-54H28L64-10H0Z" fill="#166534" />
      <path d="M-26-100Q4-84 28-108M-38-56Q6-36 42-66M-50-14Q10 4 52-24" stroke="#fcd34d" strokeWidth="3" fill="none" />
      {BALLS.map(([x, y, color]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="5" fill={color} />
      ))}
      <path d="M0-170l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1Z" fill="#fbbf24" />
    </svg>
  );
}
