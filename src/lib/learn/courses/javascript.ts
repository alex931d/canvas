import { chapters, type Course } from "../types";
import { CH1 } from "./cs/ch01";
import { CH2 } from "./cs/ch02";
import { CH3 } from "./cs/ch03";
import { CH4 } from "./cs/ch04";
import { CH5 } from "./cs/ch05";
import { CH6 } from "./cs/ch06";
import { CH7 } from "./cs/ch07";
import { CH8 } from "./cs/ch08";
import { CH9 } from "./cs/ch09";

/**
 * Computer science with JavaScript, in chapters that follow the order of the
 * language half of Marijn Haverbeke's Eloquent JavaScript (4th edition):
 * values, program structure, functions, data structures, higher-order
 * functions, objects, errors, regular expressions and asynchronous code.
 * The lessons, examples and exercises are our own. Code steps run in the
 * page and can be edited or opened on a canvas; program questions are
 * checked by running hidden tests.
 */
export const JAVASCRIPT: Course = {
  id: "javascript",
  title: "Computer science with JavaScript",
  subject: "Computer science",
  blurb:
    "Learn to program by writing it: values and control flow, functions and recursion, arrays and objects, higher-order functions, classes, errors, regular expressions and async code.",
  level:
    "A first programming course. No experience needed, just algebra-level maths.",
  icon: "{ }",
  cover: "neon",
  track: "javascript",
  follows:
    "Follows the chapter order of Marijn Haverbeke, Eloquent JavaScript (4th edition), so it pairs well with that book (free to read at eloquentjavascript.net). The lessons, examples and exercises are our own.",
  ...chapters(CH1, CH2, CH3, CH4, CH5, CH6, CH7, CH8, CH9),
};
