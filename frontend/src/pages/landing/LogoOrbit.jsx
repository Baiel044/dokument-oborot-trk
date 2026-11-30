import { motion } from "motion/react";

const EASE_OUT = [0.16, 1, 0.3, 1];

// Geometry in the SVG's 0–100 coordinate space; the node layer uses the same numbers as percentages.
const CENTER = 50;
const RADIUS = 40;
const INNER_RADIUS = 15;

function nodePosition(index, total) {
  const angle = (-90 + (360 / total) * index) * (Math.PI / 180);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Labels sit outside the circle: above/below for the top and bottom nodes, to the side for the rest.
  let side = cos < 0 ? "left" : "right";
  if (Math.abs(cos) < 0.2) side = sin < 0 ? "top" : "bottom";
  return { x: CENTER + RADIUS * cos, y: CENTER + RADIUS * sin, side };
}

/**
 * The college logo with items orbiting around it. Each item is a button:
 * hovering, focusing or clicking it calls onSelect, and the selected one is highlighted.
 */
export function LogoOrbit({ items, activeIndex, onSelect, logoAlt, label }) {
  const nodes = items.map((item, index) => ({ item, ...nodePosition(index, items.length) }));

  return (
    <div className="landing-orbit">
      <div className="landing-orbit-stage">
        <svg className="landing-orbit-lines" viewBox="0 0 100 100" aria-hidden="true">
          <circle className="landing-orbit-ring" cx={CENTER} cy={CENTER} r={RADIUS} />
          <circle className="landing-orbit-ring landing-orbit-ring--mid" cx={CENTER} cy={CENTER} r={RADIUS * 0.62} />
          {nodes.map((node, index) => (
            <motion.line
              key={node.item.title}
              className={`landing-orbit-spoke${activeIndex === index ? " is-active" : ""}`}
              x1={CENTER}
              y1={CENTER}
              x2={node.x}
              y2={node.y}
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.8, delay: 0.2 + index * 0.08, ease: EASE_OUT }}
            />
          ))}
          <g className="landing-orbit-satellites">
            <circle cx={CENTER} cy={CENTER - RADIUS * 0.62} r="0.9" />
            <circle className="is-teal" cx={CENTER + RADIUS * 0.62} cy={CENTER} r="0.7" />
          </g>
          <g className="landing-orbit-satellites landing-orbit-satellites--reverse">
            <circle className="is-teal" cx={CENTER} cy={CENTER + RADIUS} r="0.8" />
            <circle cx={CENTER - RADIUS} cy={CENTER} r="0.7" />
          </g>
          <circle className="landing-orbit-core-ring" cx={CENTER} cy={CENTER} r={INNER_RADIUS} />
        </svg>

        <motion.div
          className="landing-orbit-core"
          initial={{ opacity: 0, scale: 0.6 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ type: "spring", stiffness: 200, damping: 16 }}
        >
          <span className="landing-orbit-pulse" aria-hidden="true" />
          <img src="/logo/college-logo-256.webp" alt={logoAlt} width="256" height="256" loading="lazy" decoding="async" />
        </motion.div>

        <motion.ul
          className="landing-orbit-nodes"
          aria-label={label}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={{ hidden: {}, visible: { transition: { delayChildren: 0.4, staggerChildren: 0.08 } } }}
        >
          {nodes.map((node, index) => (
            <motion.li
              key={node.item.title}
              className={`landing-orbit-node landing-orbit-node--${node.side}${activeIndex === index ? " is-active" : ""}`}
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
              variants={{
                hidden: { opacity: 0, scale: 0.4 },
                visible: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 320, damping: 18 } },
              }}
            >
              <button
                type="button"
                className="landing-orbit-button"
                aria-pressed={activeIndex === index}
                onMouseEnter={() => onSelect(index)}
                onFocus={() => onSelect(index)}
                onClick={() => onSelect(index)}
              >
                <span className="landing-orbit-dot" aria-hidden="true" />
                <span className="landing-orbit-label">{node.item.title}</span>
              </button>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </div>
  );
}
