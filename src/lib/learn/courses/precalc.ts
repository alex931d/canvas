import {
  choose,
  type Course,
  example,
  expr,
  graph,
  lab,
  lesson,
  num,
  practice,
  read,
  written,
} from "../types";

const m = String.raw;

export const PRECALC: Course = {
  id: "precalc",
  title: "Pre-calculus",
  subject: "Pre-calculus",
  blurb:
    "Functions, their graphs, exponentials, logarithms and trigonometry: everything calculus is built on.",
  level:
    "For students heading into calculus. You'll need algebra: solving equations and working with powers and fractions.",
  icon: "📈",
  cover: "ocean",
  track: "precalc",
  lessons: [
    lesson(
      "functions",
      "Functions",
      "Read function notation, find a domain and range, and combine functions.",
      read(
        "What a function is",
        m`A **function** is a rule that turns each input into exactly one output. We write $f(x)$ for the output when the input is $x$.

If $f(x) = x^2 + 1$, then $f(3) = 3^2 + 1 = 10$ and $f(-2) = 5$. Anything can go in the brackets: $f(a + 1) = (a+1)^2 + 1$.

- The **domain** is every input the rule allows. You can't divide by zero or take the square root of a negative number, so $g(x) = \sqrt{x - 4}$ has domain $x \ge 4$.
- The **range** is every output the function actually produces. $f(x) = x^2 + 1$ never goes below 1, so its range is $y \ge 1$.`,
      ),
      read(
        "Composition and inverses",
        m`**Composition** feeds one function into another: $(f \circ g)(x) = f(g(x))$. Work from the inside out. With $f(x) = 2x$ and $g(x) = x + 3$: $f(g(x)) = 2(x+3)$, but $g(f(x)) = 2x + 3$. Order matters.

An **inverse** $f^{-1}$ undoes $f$: if $f(2) = 7$ then $f^{-1}(7) = 2$. To find it, write $y = f(x)$, swap $x$ and $y$, and solve for $y$. Only a function that never gives the same output twice (it passes the *horizontal line test*) has an inverse.`,
      ),
      example(
        "Find an inverse",
        m`Find the inverse of $f(x) = \dfrac{3x - 1}{2}$.`,
        m`Write $y = \dfrac{3x-1}{2}$.`,
        m`Swap $x$ and $y$: $x = \dfrac{3y - 1}{2}$.`,
        m`Solve for $y$: $2x = 3y - 1$, so $3y = 2x + 1$ and $y = \dfrac{2x+1}{3}$.`,
        m`So $f^{-1}(x) = \dfrac{2x+1}{3}$. Check: $f(1) = 1$ and $f^{-1}(1) = 1$. ✓`,
      ),
      practice(
        num(
          m`If $f(x) = 2x^2 - 3x$, what is $f(-2)$?`,
          14,
          m`$f(-2) = 2(4) - 3(-2) = 8 + 6 = 14$.`,
        ),
        choose(
          m`What is the domain of $h(x) = \dfrac{1}{x - 5}$?`,
          [m`All real numbers`, m`$x \ne 5$`, m`$x > 5$`, m`$x \ge 0$`],
          1,
          m`Only $x = 5$ makes the bottom zero, so every other number is allowed.`,
        ),
        expr(
          m`With $f(x) = x^2$ and $g(x) = x - 1$, write $f(g(x))$.`,
          "(x-1)^2",
          m`Put $g(x)$ into $f$: $f(x - 1) = (x-1)^2 = x^2 - 2x + 1$.`,
        ),
        expr(
          m`Find the inverse of $f(x) = 4x + 8$.`,
          "(x-8)/4",
          m`$x = 4y + 8$, so $y = \dfrac{x - 8}{4}$.`,
        ),
      ),
    ),
    lesson(
      "transformations",
      "Moving graphs",
      "Shift, stretch and flip a graph, and read the changes from its equation.",
      read(
        "Four moves",
        m`Start from a graph you know, like $y = x^2$, and change its equation:

- $y = f(x) + k$ moves it **up** by $k$ (down if $k < 0$).
- $y = f(x - h)$ moves it **right** by $h$. The sign looks backwards: $(x - 3)^2$ is shifted right 3.
- $y = a\,f(x)$ stretches it **vertically** by $a$; if $a < 0$ it also flips upside down.
- $y = f(bx)$ squeezes it **horizontally** by a factor $b$.

Putting them together, $y = a(x - h)^2 + k$ is the parabola $y = x^2$ stretched by $a$ with its vertex moved to $(h, k)$.`,
      ),
      graph(
        "Try it",
        m`Move the sliders and watch $y = a(x-h)^2 + k$ change. The grey curve is $y = x^2$.`,
        {
          fns: [{ expr: "x^2", color: "#b9b5ab" }, { expr: "a(x-h)^2+k" }],
          params: [
            { name: "a", value: 1, min: -3, max: 3 },
            { name: "h", value: 2, min: -5, max: 5 },
            { name: "k", value: -1, min: -5, max: 5 },
          ],
          x: [-8, 8],
          y: [-8, 8],
        },
        m`Where is the vertex when $h = -3$ and $k = 2$? What does a negative $a$ do?`,
      ),
      example(
        "Read the moves",
        m`Describe how $y = -2(x + 1)^2 + 4$ comes from $y = x^2$.`,
        m`$(x + 1)$ is $(x - (-1))$, so $h = -1$: shift **left** 1.`,
        m`The $-2$ stretches it by 2 and flips it upside down.`,
        m`$+4$ moves it up 4. The vertex is $(-1, 4)$, and it's the highest point because the parabola opens down.`,
      ),
      practice(
        choose(
          m`The graph of $y = |x - 4| - 2$ is $y = |x|$ moved…`,
          [
            "left 4, up 2",
            "right 4, down 2",
            "right 4, up 2",
            "left 4, down 2",
          ],
          1,
          m`$x - 4$ shifts right by 4, and $-2$ shifts down by 2.`,
        ),
        num(
          m`What is the $y$-coordinate of the vertex of $y = 3(x - 5)^2 - 7$?`,
          -7,
          m`In $a(x-h)^2 + k$ the vertex is $(h, k) = (5, -7)$.`,
        ),
        expr(
          m`Write the equation of $y = x^2$ shifted left 2 and up 3.`,
          "(x+2)^2+3",
          m`Left 2 means $x \to x + 2$; up 3 means add 3: $y = (x+2)^2 + 3$.`,
        ),
      ),
    ),
    lesson(
      "lines",
      "Lines and slope",
      "Find a slope, write the equation of a line, and tell parallel from perpendicular.",
      read(
        "Slope",
        m`The **slope** of a line measures how steep it is: how much $y$ goes up for each 1 that $x$ goes across.

$$m = \frac{y_2 - y_1}{x_2 - x_1} = \frac{\text{rise}}{\text{run}}$$

A line with slope $m$ through $(x_1, y_1)$ is $y - y_1 = m(x - x_1)$ (**point-slope form**), which tidies to $y = mx + b$ (**slope-intercept form**), where $b$ is where it crosses the $y$-axis.

- **Parallel** lines have the same slope.
- **Perpendicular** lines have slopes that multiply to $-1$: if one is $2$, the other is $-\tfrac12$.`,
      ),
      example(
        "A line through two points",
        m`Find the equation of the line through $(1, 3)$ and $(4, 9)$.`,
        m`Slope: $m = \dfrac{9 - 3}{4 - 1} = \dfrac{6}{3} = 2$.`,
        m`Point-slope with $(1, 3)$: $y - 3 = 2(x - 1)$.`,
        m`Tidy: $y = 2x + 1$. Check $(4, 9)$: $2(4) + 1 = 9$. ✓`,
      ),
      graph("Slope you can see", m`Change $m$ and $b$ in $y = mx + b$.`, {
        fns: [{ expr: "m x + b" }],
        params: [
          { name: "m", value: 2, min: -4, max: 4 },
          { name: "b", value: 1, min: -5, max: 5 },
        ],
        x: [-6, 6],
        y: [-6, 6],
        points: [
          { x: 1, y: 3, label: "(1, 3)" },
          { x: 4, y: 9, label: "(4, 9)" },
        ],
      }),
      practice(
        num(
          m`What is the slope of the line through $(-2, 5)$ and $(3, -5)$?`,
          -2,
          m`$m = \dfrac{-5 - 5}{3 - (-2)} = \dfrac{-10}{5} = -2$.`,
        ),
        expr(
          m`Write the line with slope $-3$ through $(2, 1)$ as $y = \ldots$`,
          "-3x+7",
          m`$y - 1 = -3(x - 2)$, so $y = -3x + 6 + 1 = -3x + 7$.`,
        ),
        num(
          m`A line is perpendicular to $y = 4x - 1$. What is its slope?`,
          -0.25,
          m`Perpendicular slopes multiply to $-1$: $4 \cdot m = -1$, so $m = -\tfrac14$.`,
        ),
      ),
    ),
    lesson(
      "quadratics",
      "Quadratics",
      "Solve quadratic equations three ways and use the discriminant.",
      read(
        "Three ways to solve",
        m`A **quadratic** is $ax^2 + bx + c$ with $a \ne 0$. To solve $ax^2 + bx + c = 0$:

1. **Factor**, if it factors nicely: $x^2 - 5x + 6 = (x-2)(x-3)$, so $x = 2$ or $x = 3$.
2. **Complete the square**: rewrite as $a(x-h)^2 + k$ and solve.
3. The **quadratic formula**, which always works:
$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$

The **discriminant** $\Delta = b^2 - 4ac$ tells you how many real solutions there are before you solve: two if $\Delta > 0$, one if $\Delta = 0$, none if $\Delta < 0$ (the parabola doesn't touch the $x$-axis).`,
      ),
      example(
        "The formula",
        m`Solve $2x^2 + 3x - 2 = 0$.`,
        m`$a = 2$, $b = 3$, $c = -2$. Discriminant: $9 - 4(2)(-2) = 9 + 16 = 25$.`,
        m`$x = \dfrac{-3 \pm \sqrt{25}}{4} = \dfrac{-3 \pm 5}{4}$.`,
        m`So $x = \dfrac{2}{4} = \tfrac12$ or $x = \dfrac{-8}{4} = -2$.`,
        m`Check by factoring: $2x^2 + 3x - 2 = (2x - 1)(x + 2)$. ✓`,
      ),
      graph(
        "Where it crosses",
        m`The solutions are where the parabola crosses the $x$-axis. Slide $c$ and watch two crossings become one, then none.`,
        {
          fns: [{ expr: "x^2 + 2x + c" }],
          params: [{ name: "c", value: -3, min: -6, max: 4 }],
          x: [-6, 4],
          y: [-6, 8],
        },
        m`At what value of $c$ is there exactly one crossing? (Use the discriminant: $4 - 4c = 0$.)`,
      ),
      practice(
        num(
          m`Solve $x^2 - 7x + 10 = 0$. Give the **larger** solution.`,
          5,
          m`$(x - 2)(x - 5) = 0$, so $x = 2$ or $x = 5$.`,
        ),
        num(
          m`What is the discriminant of $3x^2 - 4x + 2$?`,
          -8,
          m`$b^2 - 4ac = 16 - 24 = -8$. It's negative, so there are no real solutions.`,
        ),
        num(
          m`Solve $x^2 + 4x - 1 = 0$. Give the **positive** solution to 3 decimal places.`,
          -2 + Math.sqrt(5),
          m`$x = \dfrac{-4 \pm \sqrt{16 + 4}}{2} = -2 \pm \sqrt5$. The positive one is $-2 + \sqrt5 \approx 0.236$.`,
          { tol: 0.002 },
        ),
      ),
    ),
    lesson(
      "polynomials-rational",
      "Polynomials and rational functions",
      "Predict end behaviour, find zeros, and find a rational function's asymptotes.",
      read(
        "Polynomials",
        m`A **polynomial** like $p(x) = 2x^3 - x + 5$ is a sum of powers of $x$. Its **degree** is the highest power (here 3) and its **leading coefficient** is the number in front (2).

For large $|x|$ the leading term wins, which sets the **end behaviour**: $2x^3$ goes up to the right and down to the left. An even degree with a positive leading coefficient goes up at both ends.

A **zero** is an $x$ where $p(x) = 0$. If $p(a) = 0$ then $(x - a)$ is a factor (the *factor theorem*). A degree-$n$ polynomial has at most $n$ zeros.`,
      ),
      read(
        "Rational functions",
        m`A **rational function** is one polynomial over another, like $r(x) = \dfrac{2x + 1}{x - 3}$.

- **Vertical asymptotes** are where the bottom is zero (and the top isn't): here $x = 3$.
- The **horizontal asymptote** comes from comparing degrees. Same degree: divide the leading coefficients ($y = \tfrac21 = 2$). Bottom bigger: $y = 0$. Top bigger: no horizontal asymptote.`,
      ),
      graph(
        "See the asymptotes",
        m`$r(x) = \dfrac{2x + 1}{x - 3}$ shoots off near $x = 3$ and levels out towards $y = 2$.`,
        {
          fns: [{ expr: "(2x+1)/(x-3)" }, { expr: "2", color: "#b9b5ab" }],
          x: [-10, 14],
          y: [-10, 12],
        },
      ),
      example(
        "Factor a cubic",
        m`Factor $p(x) = x^3 - 2x^2 - 5x + 6$.`,
        m`Try small whole numbers: $p(1) = 1 - 2 - 5 + 6 = 0$, so $(x - 1)$ is a factor.`,
        m`Divide: $x^3 - 2x^2 - 5x + 6 = (x - 1)(x^2 - x - 6)$.`,
        m`Factor the quadratic: $x^2 - x - 6 = (x - 3)(x + 2)$.`,
        m`So $p(x) = (x-1)(x-3)(x+2)$, with zeros $1, 3, -2$.`,
      ),
      practice(
        choose(
          m`As $x \to -\infty$, what does $f(x) = -x^4 + 3x$ do?`,
          [
            m`$f(x) \to +\infty$`,
            m`$f(x) \to -\infty$`,
            m`$f(x) \to 0$`,
            m`$f(x) \to 3$`,
          ],
          1,
          m`The leading term $-x^4$ is even degree with a negative coefficient, so it goes down at both ends.`,
        ),
        num(
          m`What is the horizontal asymptote of $y = \dfrac{6x^2 - 1}{3x^2 + x}$? Give its $y$-value.`,
          2,
          m`Same degree on top and bottom: $\tfrac63 = 2$.`,
        ),
        num(
          m`$r(x) = \dfrac{x + 4}{x^2 - 9}$ has two vertical asymptotes. What is the positive one?`,
          3,
          m`$x^2 - 9 = (x-3)(x+3) = 0$ at $x = \pm 3$; the top isn't zero there. The positive one is $x = 3$.`,
        ),
      ),
    ),
    lesson(
      "exponentials",
      "Exponential functions",
      "Model growth and decay with exponentials, and meet the number e.",
      read(
        "Growth by a factor",
        m`An **exponential function** multiplies by the same factor every step: $f(x) = a \cdot b^x$, where $a$ is the starting value and $b > 0$ is the growth factor.

- $b > 1$ is **growth**: $1000 \cdot 1.05^t$ is 1,000 dollars growing 5% a year.
- $0 < b < 1$ is **decay**: $80 \cdot 0.5^{t/3}$ halves every 3 hours (a half-life of 3).

The most natural base is $e \approx 2.718$. Growing continuously at rate $r$ gives $A = P e^{rt}$. Exponentials eventually outgrow any polynomial.`,
      ),
      graph(
        "Bases",
        m`Slide the base $b$ in $y = b^x$. Below 1 it decays; above 1 it grows. Every one passes through $(0, 1)$.`,
        {
          fns: [{ expr: "b^x" }, { expr: "e^x", color: "#b9b5ab" }],
          params: [{ name: "b", value: 2, min: 0.2, max: 4 }],
          x: [-4, 4],
          y: [-1, 10],
        },
      ),
      example(
        "Compound interest",
        m`2,000 dollars is invested at 6% a year, compounded monthly. How much is there after 5 years?`,
        m`Monthly rate: $\tfrac{0.06}{12} = 0.005$. Number of months: $12 \times 5 = 60$.`,
        m`$A = 2000(1.005)^{60}$.`,
        m`$1.005^{60} \approx 1.34885$, so $A \approx 2697.70$ dollars.`,
      ),
      practice(
        num(
          m`A culture of 500 bacteria doubles every 4 hours. How many after 12 hours?`,
          4000,
          m`12 hours is 3 doublings: $500 \cdot 2^3 = 4000$.`,
        ),
        num(
          m`Find $A = 100e^{0.03 \cdot 10}$ to 2 decimal places.`,
          100 * Math.exp(0.3),
          m`$e^{0.3} \approx 1.34986$, so $A \approx 134.99$.`,
          { tol: 0.01 },
        ),
        choose(
          m`Which describes $f(t) = 40(0.8)^t$?`,
          [
            "Grows 80% each step",
            "Decays 20% each step",
            "Decays 80% each step",
            "Grows 20% each step",
          ],
          1,
          m`Multiplying by 0.8 keeps 80%, so it loses 20% each step.`,
        ),
      ),
    ),
    lesson(
      "logarithms",
      "Logarithms",
      "Use the log laws and solve exponential equations.",
      read(
        "Undoing exponentials",
        m`A **logarithm** answers "what power?": $\log_b y = x$ means $b^x = y$. So $\log_2 8 = 3$ because $2^3 = 8$. $\ln$ is $\log_e$, and $\log$ alone usually means $\log_{10}$.

The laws come from the laws of exponents:
$$\log(xy) = \log x + \log y, \qquad \log\frac{x}{y} = \log x - \log y, \qquad \log(x^n) = n\log x$$

The last one is the key to solving for an exponent: take a log of both sides and bring the power down. You can only take logs of positive numbers, so $\ln x$ has domain $x > 0$.`,
      ),
      example(
        "Solve for the exponent",
        m`Solve $3 \cdot 2^x = 48$.`,
        m`Divide by 3: $2^x = 16$.`,
        m`$16 = 2^4$, so $x = 4$. (Or: $x = \dfrac{\ln 16}{\ln 2} = 4$.)`,
      ),
      example(
        "When it isn't a neat power",
        m`How long does money take to double at 7% a year (compounded yearly)?`,
        m`Solve $1.07^t = 2$.`,
        m`Take $\ln$: $t \ln 1.07 = \ln 2$, so $t = \dfrac{\ln 2}{\ln 1.07} \approx \dfrac{0.6931}{0.06766} \approx 10.24$ years.`,
      ),
      practice(
        num(m`What is $\log_3 81$?`, 4, m`$3^4 = 81$.`),
        num(
          m`Solve $5^{x} = 40$ to 3 decimal places.`,
          Math.log(40) / Math.log(5),
          m`$x = \dfrac{\ln 40}{\ln 5} \approx \dfrac{3.6889}{1.6094} \approx 2.292$.`,
          { tol: 0.002 },
        ),
        num(
          m`Simplify $\log_2 12 - \log_2 3$.`,
          2,
          m`$\log_2 \tfrac{12}{3} = \log_2 4 = 2$.`,
        ),
        num(
          m`Solve $\ln(x - 1) = 2$ to 3 decimal places.`,
          1 + Math.exp(2),
          m`$x - 1 = e^2$, so $x = 1 + e^2 \approx 8.389$.`,
          { tol: 0.002 },
        ),
      ),
    ),
    lesson(
      "unit-circle",
      "Angles and the unit circle",
      "Work in radians and read sine and cosine off the unit circle.",
      read(
        "Radians",
        m`A **radian** is the angle that cuts off an arc as long as the radius. A full turn is $2\pi$ radians, so
$$180^\circ = \pi \text{ rad}, \qquad 1^\circ = \frac{\pi}{180}\text{ rad}.$$

Calculus always uses radians, because then an arc of angle $\theta$ on a circle of radius $r$ has length exactly $r\theta$.`,
      ),
      read(
        "The unit circle",
        m`Put an angle $\theta$ at the centre of a circle of radius 1, measured anticlockwise from the positive $x$-axis. The point where it meets the circle is
$$(\cos\theta, \sin\theta).$$

So $\cos\theta$ is the $x$-coordinate and $\sin\theta$ the $y$-coordinate, and $\tan\theta = \dfrac{\sin\theta}{\cos\theta}$. Because the point is on the circle, $\sin^2\theta + \cos^2\theta = 1$ for every angle.

Worth knowing by heart: $\sin\frac{\pi}{6} = \tfrac12$, $\sin\frac{\pi}{4} = \tfrac{\sqrt2}{2}$, $\sin\frac{\pi}{3} = \tfrac{\sqrt3}{2}$ (and cosine is the same list backwards). The signs come from the quadrant: in the second quadrant $x < 0$, so cosine is negative.`,
      ),
      example(
        "An angle past 90°",
        m`Find $\cos\dfrac{2\pi}{3}$.`,
        m`$\dfrac{2\pi}{3} = 120^\circ$, in the second quadrant, where $x$ (cosine) is negative.`,
        m`Its reference angle is $180^\circ - 120^\circ = 60^\circ = \dfrac{\pi}{3}$, and $\cos\dfrac{\pi}{3} = \tfrac12$.`,
        m`So $\cos\dfrac{2\pi}{3} = -\tfrac12$.`,
      ),
      practice(
        num(
          m`Convert $135^\circ$ to radians (to 3 decimal places).`,
          (3 * Math.PI) / 4,
          m`$135 \cdot \dfrac{\pi}{180} = \dfrac{3\pi}{4} \approx 2.356$.`,
          { tol: 0.002 },
        ),
        num(
          m`What is $\sin\dfrac{7\pi}{6}$?`,
          -0.5,
          m`$\dfrac{7\pi}{6} = 210^\circ$, third quadrant (sine negative), reference angle $30^\circ$: $-\tfrac12$.`,
        ),
        num(
          m`If $\sin\theta = 0.6$ and $\theta$ is in the first quadrant, what is $\cos\theta$?`,
          0.8,
          m`$\cos^2\theta = 1 - 0.36 = 0.64$, and cosine is positive in the first quadrant: $0.8$.`,
        ),
      ),
    ),
    lesson(
      "trig-graphs",
      "Graphs of sine and cosine",
      "Read the amplitude, period and shift of a wave, and see one in a real spring.",
      read(
        "Waves",
        m`As $\theta$ goes round the circle, $\sin\theta$ rises and falls between $-1$ and $1$, repeating every $2\pi$. The general wave is
$$y = A\sin(B(x - C)) + D$$

- $|A|$ is the **amplitude**: how far it swings from the middle.
- The **period** is $\dfrac{2\pi}{B}$: how long one full wave takes.
- $C$ shifts it sideways, $D$ moves the middle line up or down.

Cosine is the same wave shifted: $\cos x = \sin\!\left(x + \tfrac{\pi}{2}\right)$.`,
      ),
      graph(
        "Build a wave",
        m`Change the amplitude $a$ and the frequency $b$ in $y = a\sin(bx)$.`,
        {
          fns: [{ expr: "a sin(b x)" }],
          params: [
            { name: "a", value: 2, min: -4, max: 4 },
            { name: "b", value: 1, min: 0.25, max: 4 },
          ],
          x: [-7, 7],
          y: [-5, 5],
        },
      ),
      lab(
        "A real wave",
        m`A mass on a spring moves in exactly this shape: its displacement is $x(t) = A\cos(\omega t)$, with $\omega = \sqrt{k/m}$. The graph beside it draws the wave as it goes.`,
        {
          sim: "spring",
          params: { mass: 1, k: 16, amplitude: 0.5, damping: 0 },
          graph: "x",
        },
        m`With $k = 16$ and $m = 1$, $\omega = 4$. What period do you expect? (Check it against the lab: $2\pi/4 \approx 1.57$ s.)`,
      ),
      practice(
        num(
          m`What is the period of $y = 3\sin(4x)$? (3 decimal places)`,
          Math.PI / 2,
          m`Period $= \dfrac{2\pi}{4} = \dfrac{\pi}{2} \approx 1.571$.`,
          { tol: 0.002 },
        ),
        num(
          m`What is the amplitude of $y = -5\cos(2x) + 1$?`,
          5,
          m`The amplitude is $|{-5}| = 5$. (The $+1$ moves the middle line, not the size.)`,
        ),
        num(
          m`What is the largest value of $y = 2\sin x + 3$?`,
          5,
          m`$\sin x$ is at most 1, so $y$ is at most $2 + 3 = 5$.`,
        ),
      ),
    ),
    lesson(
      "trig-identities",
      "Identities and trig equations",
      "Use the key identities and solve trigonometric equations on an interval.",
      read(
        "The identities you'll use most",
        m`$$\sin^2 x + \cos^2 x = 1$$
$$\sin 2x = 2\sin x\cos x, \qquad \cos 2x = \cos^2 x - \sin^2 x = 1 - 2\sin^2 x = 2\cos^2 x - 1$$
$$\sin(a \pm b) = \sin a\cos b \pm \cos a\sin b$$

Use them to rewrite an expression into one you can work with, often so that only one trig function is left.`,
      ),
      example(
        "Solve on an interval",
        m`Solve $2\sin^2 x - \sin x - 1 = 0$ for $0 \le x < 2\pi$.`,
        m`It's a quadratic in $s = \sin x$: $2s^2 - s - 1 = (2s + 1)(s - 1) = 0$.`,
        m`$\sin x = 1$ gives $x = \dfrac{\pi}{2}$.`,
        m`$\sin x = -\tfrac12$ gives $x = \dfrac{7\pi}{6}$ and $x = \dfrac{11\pi}{6}$ (third and fourth quadrants).`,
        m`So $x = \dfrac{\pi}{2}, \dfrac{7\pi}{6}, \dfrac{11\pi}{6}$.`,
      ),
      practice(
        num(
          m`How many solutions does $\cos x = 0.3$ have for $0 \le x < 2\pi$?`,
          2,
          m`The horizontal line $y = 0.3$ meets one full cosine wave twice: once in the first quadrant and once in the fourth.`,
        ),
        expr(
          m`Simplify $\dfrac{\sin 2x}{\sin x}$ (for $\sin x \ne 0$).`,
          "2cos(x)",
          m`$\dfrac{2\sin x\cos x}{\sin x} = 2\cos x$.`,
          { domain: [0.2, 2.9] },
        ),
        written(
          m`Show that $(\sin x + \cos x)^2 = 1 + \sin 2x$.`,
          m`Expand: $\sin^2 x + 2\sin x\cos x + \cos^2 x$. Use $\sin^2 x + \cos^2 x = 1$ and $2\sin x\cos x = \sin 2x$ to get $1 + \sin 2x$.`,
          m`$(\sin x + \cos x)^2 = \sin^2 x + 2\sin x\cos x + \cos^2 x = (\sin^2 x + \cos^2 x) + 2\sin x\cos x = 1 + \sin 2x$.`,
        ),
      ),
    ),
  ],
};
