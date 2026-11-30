import { useState } from "react";
import { motion } from "motion/react";

const EASE_OUT = [0.16, 1, 0.3, 1];

// Geometry in the SVG's 0–100 coordinate space; the node layer uses the same numbers as percentages.
const CENTER = 50;
const RADIUS = 40;
const INNER_RADIUS = 15;

function nodePosition(index, total) {
  const angle = (-90 + (360 / total) * index) * (Math.PI / 180);
  const x = CENTER + RADIUS * Math.cos(angle);
  const y = CENTER + RADIUS * Math.sin(angle);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Labels sit outside the circle: above/below for the top and bottom nodes, to the side for the rest.
  let side = cos < 0 ? "left" : "right";
  if (Math.abs(cos) < 0.2) side = sin < 0 ? "top" : "bottom";
  return { x, y, side };
}

/**
 * An animated "orbit" of the system's modules around the college logo.
 * Decorative but readable: the modules are a real list, so screen readers announce them.
 */
export function ModulesOrbit({ modules, logoAlt }) {
  const [active, setActive] = useState(null);
  const nodes = modules.map((label, index) => ({ label, ...nodePosition(index, modules.length) }));

  return (
    <div className="landing-orbit">
      <div className="landing-orbit-stage">
        <svg className="landing-orbit-lines" viewBox="0 0 100 100" aria-hidden="true">
          <circle className="landing-orbit-ring" cx={CENTER} cy={CENTER} r={RADIUS} />
          <circle className="landing-orbit-ring landing-orbit-ring--mid" cx={CENTER} cy={CENTER} r={RADIUS * 0.62} />
          {nodes.map((node, index) => (
            <motion.line
              key={node.label}
              className={`landing-orbit-spoke${active === index ? " is-active" : ""}`}
              x1={CENTER}
              y1={CENTER}
              x2={node.x}
              y2={node.y}
              initial={{ pathLength: 0, opacity: 0 }}
              whileInView={{ pathLength: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.8, delay: 0.2 + index * 0.05, ease: EASE_OUT }}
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
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={{ hidden: {}, visible: { transition: { delayChildren: 0.4, staggerChildren: 0.06 } } }}
        >
          {nodes.map((node, index) => (
            <motion.li
              key={node.label}
              className={`landing-orbit-node landing-orbit-node--${node.side}${active === index ? " is-active" : ""}`}
              style={{ left: `${node.x}%`, top: `${node.y}%` }}
              variants={{
                hidden: { opacity: 0, scale: 0.4 },
                visible: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 320, damping: 18 } },
              }}
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
            >
              <span className="landing-orbit-dot" aria-hidden="true" />
              <span className="landing-orbit-label">{node.label}</span>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </div>
  );
}
