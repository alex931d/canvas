import { chapters, type Course } from "../types";
import { CH1 } from "./precalc/ch01";
import { CH2 } from "./precalc/ch02";
import { CH3 } from "./precalc/ch03";
import { CH4 } from "./precalc/ch04";
import { CH5 } from "./precalc/ch05";
import { CH6 } from "./precalc/ch06";
import { CH7 } from "./precalc/ch07";
import { CH8 } from "./precalc/ch08";
import { CH9 } from "./precalc/ch09";
import { CH10 } from "./precalc/ch10";
import { CH11 } from "./precalc/ch11";

/**
 * Pre-calculus, in chapters that follow the order of Stewart, Redlin and
 * Watson's Precalculus: Mathematics for Calculus (8th edition), taking about
 * half the sections of each chapter. The lessons, examples and questions are
 * our own. Every lesson reads at length before any math, closes with a quiz,
 * and every chapter ends with a scored test.
 */
export const PRECALC: Course = {
  id: "precalc",
  title: "Pre-calculus",
  subject: "Pre-calculus",
  blurb:
    "Algebra, functions, polynomials, exponentials and logarithms, trigonometry, vectors, matrices, conics and sequences: everything calculus is built on.",
  level:
    "For students heading into calculus. You'll need school algebra: working with fractions, powers and simple equations.",
  icon: "📈",
  cover: "ocean",
  track: "precalc",
  follows:
    "Follows the chapter order of Stewart, Redlin and Watson, Precalculus: Mathematics for Calculus (8th edition), so it pairs well with that book. The lessons, examples and questions are our own.",
  ...chapters(CH1, CH2, CH3, CH4, CH5, CH6, CH7, CH8, CH9, CH10, CH11),
};
