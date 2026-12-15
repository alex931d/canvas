import { chapters, type Course } from "../types";
import { CH1 } from "./calc1/ch01";
import { CH2 } from "./calc1/ch02";
import { CH3 } from "./calc1/ch03";
import { CH4 } from "./calc1/ch04";
import { CH5 } from "./calc1/ch05";

/**
 * Calculus I, in chapters that follow the order of Anton, Bivens and Davis's
 * Calculus (10th edition): limits, derivatives, their applications, the
 * integral, and then the exponential, logarithmic and inverse trigonometric
 * functions, taking about half the sections of each chapter. The lessons,
 * examples and questions are our own. Every lesson reads at length before
 * any math, closes with a quiz, and every chapter ends with a scored test.
 */
export const CALC1: Course = {
  id: "calc1",
  title: "Calculus I",
  subject: "Calculus",
  blurb:
    "Limits, derivatives and what they're for, the integral and the fundamental theorem, and calculus with exponentials, logarithms and inverse trig functions.",
  level:
    "After pre-calculus. You'll need functions, graphs, exponentials, logs and trigonometry.",
  icon: "∫",
  cover: "dusk",
  track: "calc1",
  follows:
    "Follows the chapter order of Anton, Bivens and Davis, Calculus (10th edition), so it pairs well with that book. The lessons, examples and questions are our own.",
  ...chapters(CH1, CH2, CH3, CH4, CH5),
};
