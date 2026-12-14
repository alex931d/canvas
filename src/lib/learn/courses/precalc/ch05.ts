import {
  chapter,
  chapterTest,
  choose,
  example,
  expr,
  graph,
  lesson,
  num,
  practice,
  quiz,
  read,
} from "../../types";

const m = String.raw;

/** Chapter 5: trigonometric functions of real numbers, by the unit circle. */
export const CH5 = chapter(
  "unit-circle-trig",
  "Trigonometric functions: the unit circle",
  "Sine and cosine as coordinates on the unit circle, their exact values, signs and identities, and the waves they draw.",

  lesson(
    "unit-circle",
    "The unit circle",
    "Find terminal points on the unit circle for any real number, using reference numbers and symmetry.",
    read(
      "Walking around a circle",
      m`The **unit circle** is the circle of radius 1 centred at the origin: $x^2 + y^2 = 1$. Its circumference is $2\pi$.

Here's the idea that turns geometry into functions. Start at the point $(1, 0)$ and walk a distance $t$ around the circle: **anticlockwise** if $t$ is positive, **clockwise** if it's negative. Where you stop is the **terminal point** $P(x, y)$ determined by $t$.

- $t = \tfrac\pi2$ is a quarter of the way round: $(0, 1)$.
- $t = \pi$ is halfway: $(-1, 0)$.
- $t = 2\pi$ is all the way round, back to $(1, 0)$. So is $t = 4\pi$, and $t = 0$.
- $t = -\tfrac\pi2$ is a quarter turn clockwise: $(0, -1)$.

Every real number $t$, however large or negative, gives exactly one terminal point, and adding $2\pi$ to $t$ always gives the same point again.`,
    ),
    read(
      "The special points",
      m`A handful of terminal points can be found exactly, using the special right triangles.

**$t = \tfrac\pi4$** is halfway to $\tfrac\pi2$, on the line $y = x$. With $x = y$ and $x^2 + y^2 = 1$: $x = y = \tfrac{\sqrt2}{2}$.

**$t = \tfrac\pi6$** and **$t = \tfrac\pi3$** come from an equilateral triangle cut in half. At $\tfrac\pi6$ the point is $\left(\tfrac{\sqrt3}2, \tfrac12\right)$, and at $\tfrac\pi3$ the coordinates swap: $\left(\tfrac12, \tfrac{\sqrt3}2\right)$.

So in the first quarter of the circle:
- $t = 0$: $(1, 0)$
- $t = \tfrac\pi6$: $\left(\tfrac{\sqrt3}2, \tfrac12\right)$
- $t = \tfrac\pi4$: $\left(\tfrac{\sqrt2}2, \tfrac{\sqrt2}2\right)$
- $t = \tfrac\pi3$: $\left(\tfrac12, \tfrac{\sqrt3}2\right)$
- $t = \tfrac\pi2$: $(0, 1)$

A helpful pattern: the $y$-coordinates run $\tfrac{\sqrt0}2, \tfrac{\sqrt1}2, \tfrac{\sqrt2}2, \tfrac{\sqrt3}2, \tfrac{\sqrt4}2$, and the $x$-coordinates run the same list backwards.`,
    ),
    read(
      "Reference numbers",
      m`Every terminal point is a mirror image of one in the first quarter. The **reference number** $\bar t$ for $t$ is the shortest distance along the circle from the terminal point to the $x$-axis: a number between 0 and $\tfrac\pi2$.

To find the terminal point for any $t$:
1. Find the reference number $\bar t$ (subtract multiples of $2\pi$ first if $t$ is large).
2. Take the first-quarter point for $\bar t$.
3. Give its coordinates the **signs of the quadrant** where $t$ ends up: quadrant II has $x < 0$, quadrant III both negative, quadrant IV $y < 0$.

**Example: $t = \tfrac{5\pi}6$.** It's $\tfrac\pi6$ short of $\pi$, so $\bar t = \tfrac\pi6$, in quadrant II. The point is $\left(-\tfrac{\sqrt3}2, \tfrac12\right)$.

**Example: $t = \tfrac{29\pi}{6}$.** Subtract $4\pi = \tfrac{24\pi}6$ to get $\tfrac{5\pi}6$: the same point as before.`,
    ),
    graph(
      "Walk the circle",
      m`The unit circle, and the radius to the terminal point for $t$ (slide it). The purple segment drops from the point to the $x$-axis: its height is the point's $y$-coordinate, and its foot is at the $x$-coordinate.`,
      {
        fns: [
          {
            expr: "cos(t)",
            expr2: "sin(t)",
            kind: "param",
            t: [0, 6.2832],
            color: "#b9b5ab",
          },
          { expr: "t*cos(a)", expr2: "t*sin(a)", kind: "param", t: [0, 1] },
          {
            expr: "cos(a)",
            expr2: "t*sin(a)",
            kind: "param",
            t: [0, 1],
            color: "#8a6fc0",
          },
        ],
        params: [{ name: "a", value: 2.6, min: -6.28, max: 6.28 }],
        x: [-2, 2],
        y: [-1.25, 1.25],
      },
      m`The slider is $t$. Try $t \approx 0.52$ ($\tfrac\pi6$): the segment is exactly half the radius tall. Try a negative $t$ to go clockwise. Every full turn is $2\pi \approx 6.28$.`,
    ),
    example(
      "A terminal point",
      m`Find the terminal point for $t = -\tfrac{2\pi}{3}$.`,
      m`Clockwise $\tfrac{2\pi}3$ ends in quadrant III, $\tfrac\pi3$ short of $-\pi$. So $\bar t = \tfrac\pi3$.`,
      m`The first-quarter point for $\tfrac\pi3$ is $\left(\tfrac12, \tfrac{\sqrt3}2\right)$.`,
      m`In quadrant III both coordinates are negative: $\left(-\tfrac12, -\tfrac{\sqrt3}2\right)$.`,
    ),
    practice(
      choose(
        m`The terminal point for $t = \pi$ is…`,
        [m`$(1, 0)$`, m`$(0, 1)$`, m`$(-1, 0)$`, m`$(0, -1)$`],
        2,
        m`Halfway round.`,
      ),
      num(
        m`What is the reference number for $t = \tfrac{7\pi}{4}$? (decimal)`,
        Math.PI / 4,
        m`$2\pi - \tfrac{7\pi}4 = \tfrac\pi4 \approx 0.785$.`,
        { tol: 0.002 },
      ),
      choose(
        m`The terminal point for $t = \tfrac{4\pi}{3}$ is…`,
        [
          m`$\left(-\tfrac12, -\tfrac{\sqrt3}2\right)$`,
          m`$\left(-\tfrac{\sqrt3}2, -\tfrac12\right)$`,
          m`$\left(\tfrac12, -\tfrac{\sqrt3}2\right)$`,
          m`$\left(-\tfrac12, \tfrac{\sqrt3}2\right)$`,
        ],
        0,
        m`Quadrant III, reference number $\tfrac\pi3$.`,
      ),
    ),
    quiz(
      choose(
        m`Which $t$ gives the same terminal point as $t = \tfrac\pi4$?`,
        [
          m`$\tfrac{5\pi}4$`,
          m`$\tfrac{9\pi}4$`,
          m`$-\tfrac\pi4$`,
          m`$\tfrac{3\pi}4$`,
        ],
        1,
        m`$\tfrac{9\pi}4 = \tfrac\pi4 + 2\pi$.`,
      ),
      num(
        m`$P\left(x, \tfrac35\right)$ is on the unit circle in quadrant II. What is $x$?`,
        -0.8,
        m`$x^2 = 1 - \tfrac{9}{25} = \tfrac{16}{25}$, and $x < 0$ in quadrant II.`,
      ),
      choose(
        m`The terminal point for $t = \tfrac{11\pi}{6}$ is in quadrant…`,
        [m`I`, m`II`, m`III`, m`IV`],
        3,
        m`Just $\tfrac\pi6$ short of a full turn.`,
      ),
      num(
        m`The $y$-coordinate of the terminal point for $t = \tfrac{\pi}{6}$?`,
        0.5,
        m`$\left(\tfrac{\sqrt3}2, \tfrac12\right)$.`,
      ),
    ),
  ),

  lesson(
    "trig-functions",
    "Trigonometric functions of real numbers",
    "Define sine, cosine and tangent from the unit circle, find exact values and signs, and use the basic identities.",
    read(
      "Six functions from one point",
      m`If $t$ has terminal point $P(x, y)$ on the unit circle, we **define**
$$\sin t = y \qquad \cos t = x \qquad \tan t = \frac yx\ (x \ne 0)$$
and the three reciprocals
$$\csc t = \frac1y \qquad \sec t = \frac1x \qquad \cot t = \frac xy.$$

So sine and cosine are simply the coordinates of the terminal point. Everything from the last lesson becomes a statement about these functions: $\sin\tfrac\pi6 = \tfrac12$, $\cos\pi = -1$, $\tan\tfrac\pi4 = 1$.

Since every real $t$ has a terminal point, sine and cosine are defined for **all** real numbers, and since the point is on the unit circle, $-1 \le \sin t \le 1$ and $-1 \le \cos t \le 1$. Tangent and secant are undefined where $x = 0$, at $t = \tfrac\pi2 + k\pi$.

(Your calculator must be in **radian** mode for these values: $\sin 2$ means the sine of the real number 2, about 0.909.)`,
    ),
    read(
      "Signs and values",
      m`The signs follow from the coordinates in each quadrant:
- **I**: all positive.
- **II**: $\sin$ positive (only).
- **III**: $\tan$ positive (only).
- **IV**: $\cos$ positive (only).

Some people remember this as "**A**ll **S**tudents **T**ake **C**alculus", going anticlockwise from quadrant I.

To evaluate a trig function at any $t$ built from the special numbers, use the same three steps as before: reference number, first-quarter value, quadrant sign. So
$$\cos\frac{2\pi}3 = -\cos\frac\pi3 = -\frac12, \qquad \tan\frac{7\pi}6 = +\tan\frac\pi6 = \frac{1}{\sqrt3}, \qquad \sin\left(-\frac\pi4\right) = -\frac{\sqrt2}2.$$`,
    ),
    read(
      "Fundamental identities",
      m`Some relationships hold for every $t$, and they come straight from the definitions.

**Reciprocal identities** are the definitions of csc, sec and cot, together with $\tan t = \dfrac{\sin t}{\cos t}$.

**Pythagorean identities.** $P(x, y)$ is on the unit circle, so $x^2 + y^2 = 1$, that is,
$$\sin^2 t + \cos^2 t = 1.$$
(Here $\sin^2 t$ means $(\sin t)^2$.) Dividing through by $\cos^2 t$ or $\sin^2 t$ gives $\tan^2 t + 1 = \sec^2 t$ and $1 + \cot^2 t = \csc^2 t$.

**Even–odd properties.** $t$ and $-t$ have terminal points that are mirror images in the $x$-axis, so
$$\sin(-t) = -\sin t \qquad \cos(-t) = \cos t \qquad \tan(-t) = -\tan t.$$
Cosine is even; sine and tangent are odd.

The Pythagorean identity lets you find all the other values from just one, plus the quadrant: if $\sin t = \tfrac35$ in quadrant II, then $\cos t = -\sqrt{1 - \tfrac9{25}} = -\tfrac45$ and $\tan t = -\tfrac34$.`,
    ),
    example(
      "From one value to all",
      m`$\cos t = -\tfrac5{13}$ and $t$ is in quadrant III. Find $\sin t$ and $\tan t$.`,
      m`$\sin^2 t = 1 - \tfrac{25}{169} = \tfrac{144}{169}$, so $\sin t = \pm\tfrac{12}{13}$.`,
      m`In quadrant III sine is negative: $\sin t = -\tfrac{12}{13}$.`,
      m`$\tan t = \dfrac{-12/13}{-5/13} = \tfrac{12}5$ (positive, as it should be in III).`,
    ),
    practice(
      num(m`$\cos\tfrac{2\pi}{3} = ?$`, -0.5, m`$-\cos\tfrac\pi3$.`),
      num(
        m`$\tan\tfrac{3\pi}{4} = ?$`,
        -1,
        m`Quadrant II, reference $\tfrac\pi4$.`,
      ),
      num(
        m`$\sin t = \tfrac35$ with $t$ in quadrant II. What is $\cos t$?`,
        -0.8,
        m`$-\sqrt{1 - \tfrac9{25}} = -\tfrac45$.`,
      ),
      choose(
        m`If $\sin t < 0$ and $\cos t > 0$, $t$ is in quadrant…`,
        [m`I`, m`II`, m`III`, m`IV`],
        3,
        m`Only cosine positive: IV.`,
      ),
    ),
    quiz(
      num(m`$\sin\tfrac{3\pi}{2} = ?$`, -1, m`The point is $(0, -1)$.`),
      num(
        m`$\sec\tfrac{\pi}{3} = ?$`,
        2,
        m`$\dfrac{1}{\cos(\pi/3)} = \dfrac{1}{1/2}$.`,
      ),
      expr(
        m`Simplify $\cos t\tan t$ (write it using sin, cos or tan of t).`,
        "sin(t)",
        m`$\cos t \cdot \dfrac{\sin t}{\cos t} = \sin t$.`,
        { vars: ["t"], domain: [0.1, 1.4] },
      ),
      num(m`If $\cos t = 0.6$, what is $\cos(-t)$?`, 0.6, m`Cosine is even.`),
      num(
        m`$\sin^2(1.234) + \cos^2(1.234) = ?$`,
        1,
        m`The Pythagorean identity holds for every $t$.`,
      ),
    ),
  ),

  lesson(
    "trig-graphs",
    "Graphs of sine and cosine",
    "Graph sine and cosine curves with any amplitude, period, phase shift and midline, and recognise tangent's graph.",
    read(
      "The basic waves",
      m`As $t$ increases, the terminal point goes round and round the circle, so $\sin t$ and $\cos t$ repeat their values every $2\pi$:
$$\sin(t + 2\pi) = \sin t, \qquad \cos(t + 2\pi) = \cos t.$$
A function that repeats like this is **periodic**, and the shortest length it repeats over is its **period**: $2\pi$ for both.

Plotting $y = \sin x$ over one period: it starts at 0, rises to 1 at $\tfrac\pi2$, falls back to 0 at $\pi$, down to $-1$ at $\tfrac{3\pi}2$, and returns to 0 at $2\pi$. Then it repeats forever in both directions, a smooth wave.

$y = \cos x$ is the **same wave shifted left** by $\tfrac\pi2$: it starts at its maximum, 1. In fact $\cos x = \sin\left(x + \tfrac\pi2\right)$. Its graph is symmetric about the $y$-axis (cosine is even) while sine's is symmetric about the origin (odd).`,
    ),
    read(
      "Amplitude, period and shifts",
      m`The general sine curve is
$$y = a\sin\big(k(x - b)\big) + d,$$
and each constant does one job (cosine works exactly the same way):
- **amplitude** $|a|$: half the distance from top to bottom. The wave goes from $d - |a|$ to $d + |a|$. A negative $a$ flips the wave upside down.
- **period** $\dfrac{2\pi}{k}$: multiplying $x$ by $k$ squeezes the wave, so it fits $k$ cycles where there used to be one.
- **phase shift** $b$: the wave starts $b$ units to the right.
- **vertical shift** $d$: the wave's middle line, the **midline**, is $y = d$.

**Watch out**: in $y = \sin(2x - \pi)$, the phase shift is not $\pi$. Factor out the $k$ first: $\sin\big(2(x - \tfrac\pi2)\big)$, so the shift is $\tfrac\pi2$ and the period is $\pi$.

To sketch one cycle, start at $x = b$, mark the end at $x = b + \text{period}$, split that interval into quarters, and place the midline–max–midline–min–midline pattern on the five marks.`,
    ),
    read(
      "Tangent and the others",
      m`$y = \tan x$ behaves differently. It is undefined where $\cos x = 0$, at $x = \tfrac\pi2 + k\pi$, and has **vertical asymptotes** there. Between them it rises from $-\infty$ to $\infty$, passing through 0 at $x = 0, \pm\pi, \dots$. Its period is only $\pi$, because $\tan(x + \pi) = \tan x$ (the terminal point is opposite, so both coordinates change sign and their ratio doesn't).

$y = a\tan kx$ has period $\dfrac\pi k$; it has no amplitude, since it isn't bounded.

The reciprocal functions $\csc$, $\sec$ and $\cot$ have graphs built from these: $\csc x$ has asymptotes where $\sin x = 0$, and its U-shaped branches touch the sine curve at its peaks and troughs.`,
    ),
    graph(
      "Build a wave",
      m`$y = a\sin\big(k(x - b)\big) + c$ (teal), against $y = \sin x$ (grey). Here the slider $c$ plays the part of the vertical shift $d$.`,
      {
        fns: [
          { expr: "a*sin(k*(x - b)) + c" },
          { expr: "sin(x)", color: "#b9b5ab" },
        ],
        params: [
          { name: "a", value: 2, min: -3, max: 3 },
          { name: "k", value: 1, min: 0.25, max: 4 },
          { name: "b", value: 0.5, min: -3.14, max: 3.14 },
          { name: "c", value: 0, min: -2, max: 2 },
        ],
        x: [-7, 7],
        y: [-5, 5],
      },
      m`Set $k = 2$: two waves fit where one did, so the period is $\pi$. Then change $c$ and watch the midline move.`,
    ),
    example(
      "Read the features",
      m`Find the amplitude, period, phase shift and midline of $y = 3\cos\left(2x + \tfrac\pi2\right) - 1$.`,
      m`Factor the inside: $2x + \tfrac\pi2 = 2\left(x + \tfrac\pi4\right)$.`,
      m`Amplitude 3; period $\tfrac{2\pi}2 = \pi$; phase shift $-\tfrac\pi4$ (left $\tfrac\pi4$); midline $y = -1$.`,
      m`So it oscillates between $-4$ and $2$.`,
    ),
    practice(
      num(
        m`What is the period of $y = \sin 4x$? (decimal)`,
        Math.PI / 2,
        m`$\tfrac{2\pi}4 = \tfrac\pi2 \approx 1.571$.`,
        { tol: 0.002 },
      ),
      num(
        m`What is the amplitude of $y = -5\cos(x - 1) + 2$?`,
        5,
        m`$|a| = 5$.`,
      ),
      num(
        m`What is the phase shift of $y = \sin(3x - \pi)$? (decimal)`,
        Math.PI / 3,
        m`$3\left(x - \tfrac\pi3\right)$: right $\tfrac\pi3 \approx 1.047$.`,
        { tol: 0.002 },
      ),
      num(
        m`What is the maximum value of $y = 2\sin x + 3$?`,
        5,
        m`Midline 3 plus amplitude 2.`,
      ),
    ),
    quiz(
      choose(
        m`Which has period $\pi$?`,
        [
          m`$y = \sin x$`,
          m`$y = \tan x$`,
          m`$y = \cos\tfrac x2$`,
          m`$y = 2\sin x$`,
        ],
        1,
        m`Tangent repeats every $\pi$.`,
      ),
      choose(
        m`$y = \cos x$ is the graph of $y = \sin x$ shifted…`,
        [m`left $\tfrac\pi2$`, m`right $\tfrac\pi2$`, m`up 1`, m`left $\pi$`],
        0,
        m`$\cos x = \sin\left(x + \tfrac\pi2\right)$.`,
      ),
      num(
        m`The midline of $y = 4\sin(x) - 7$ is $y = ?$`,
        -7,
        m`The vertical shift.`,
      ),
      num(
        m`What value of $k$ gives $y = \sin kx$ a period of $4\pi$?`,
        0.5,
        m`$\tfrac{2\pi}k = 4\pi$.`,
      ),
    ),
  ),

  chapterTest(
    "test-unit-circle",
    "Chapter 5 test",
    m`Ten questions on chapter 5: terminal points and reference numbers, exact values of the trig functions, identities, and graphs of sine and cosine.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    choose(
      m`The terminal point for $t = \tfrac{3\pi}{4}$ is…`,
      [
        m`$\left(-\tfrac{\sqrt2}2, \tfrac{\sqrt2}2\right)$`,
        m`$\left(\tfrac{\sqrt2}2, -\tfrac{\sqrt2}2\right)$`,
        m`$\left(-\tfrac{\sqrt2}2, -\tfrac{\sqrt2}2\right)$`,
        m`$\left(-\tfrac12, \tfrac{\sqrt3}2\right)$`,
      ],
      0,
      m`Quadrant II, reference $\tfrac\pi4$.`,
    ),
    num(
      m`$\sin\tfrac{5\pi}{6} = ?$`,
      0.5,
      m`Quadrant II, reference $\tfrac\pi6$.`,
    ),
    num(
      m`$\cos\tfrac{5\pi}{3} = ?$`,
      0.5,
      m`Quadrant IV, reference $\tfrac\pi3$.`,
    ),
    num(m`$\tan\left(-\tfrac{\pi}{4}\right) = ?$`, -1, m`Tangent is odd.`),
    choose(
      m`If $\tan t > 0$ and $\sin t < 0$, $t$ is in quadrant…`,
      [m`I`, m`II`, m`III`, m`IV`],
      2,
      m`Tangent positive and sine negative: III.`,
    ),
    num(
      m`$\cos t = \tfrac{8}{17}$ with $t$ in quadrant IV. What is $\sin t$? (decimal, 4 places)`,
      -15 / 17,
      m`$-\sqrt{1 - \tfrac{64}{289}} = -\tfrac{15}{17}$.`,
      { tol: 0.0005 },
    ),
    expr(
      m`Simplify $\dfrac{\sin^2 t}{1 - \cos^2 t}$ (for $\sin t \ne 0$).`,
      "1",
      m`The bottom is $\sin^2 t$.`,
      { vars: ["t"], domain: [0.2, 1.4] },
    ),
    num(
      m`Period of $y = 3\cos\tfrac{x}{2}$? (decimal)`,
      4 * Math.PI,
      m`$\tfrac{2\pi}{1/2} = 4\pi$.`,
      { tol: 0.005 },
    ),
    num(m`Minimum value of $y = 3\sin 2x + 1$?`, -2, m`$1 - 3$.`),
    num(
      m`Phase shift of $y = \cos\left(2x + \tfrac{\pi}{3}\right)$? (decimal; negative means left)`,
      -Math.PI / 6,
      m`$2\left(x + \tfrac\pi6\right)$: left $\tfrac\pi6$.`,
      { tol: 0.002 },
    ),
  ),
);
