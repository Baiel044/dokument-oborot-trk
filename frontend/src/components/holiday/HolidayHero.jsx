import { ChristmasTree } from "./ChristmasTree";
import { Snow } from "./Snow";

/** Snowfall, a snowy hill and trees for the landing page's first screen. */
export function HolidayHero() {
  return (
    <>
      <Snow />
      <div className="holiday-ground" aria-hidden="true">
        <ChristmasTree className="holiday-tree--left" />
        <ChristmasTree className="holiday-tree--middle" />
        <ChristmasTree className="holiday-tree--small" />
        <ChristmasTree className="holiday-tree--right" />
        <svg className="holiday-hill" viewBox="0 0 1200 90" preserveAspectRatio="none">
          <path d="M0 44Q300 -2 600 38T1200 30V90H0Z" />
        </svg>
      </div>
    </>
  );
}
