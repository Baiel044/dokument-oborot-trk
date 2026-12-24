// A fixed pseudo-random sequence keeps the flakes in place between renders.
function createRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

const random = createRandom(7);
const FLAKES = Array.from({ length: 60 }, () => {
  const depth = random();
  const duration = 22 - depth * 10;
  return {
    "--size": `${3 + depth * 5}px`,
    "--drift": `${(random() - 0.5) * 120}px`,
    left: `${random() * 100}%`,
    opacity: 0.35 + depth * 0.55,
    animationDuration: `${duration}s`,
    // A negative delay starts the fall midway, so the sky is never empty.
    animationDelay: `${-random() * duration}s`,
  };
});

/** Falling snow that fills its positioned parent and never catches clicks. */
export function Snow({ count = FLAKES.length, className = "" }) {
  return (
    <div className={`holiday-snow ${className}`} aria-hidden="true">
      {FLAKES.slice(0, count).map((style, index) => (
        <i key={index} style={style} />
      ))}
    </div>
  );
}
