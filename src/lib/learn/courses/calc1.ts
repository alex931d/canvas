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

export const CALC1: Course = {
  id: "calc1",
  title: "Calculus I",
  subject: "Calculus",
  blurb:
    "Limits, derivatives and their uses, and your first integrals, with graphs and physics you can play with.",
  level:
    "After pre-calculus. You'll need functions, graphs, exponentials, logs and trigonometry.",
  icon: "∫",
  cover: "dusk",
  track: "calc1",
  lessons: [
    lesson(
      "functions-review",
      "Functions and their graphs",
      "Recognise the graphs calculus uses most, and the facts about each that you'll lean on.",
      read(
        "The cast of characters",
        m`Calculus studies how functions change, so it helps to know the usual ones on sight:

- **Polynomials** like $x^3 - 2x$: smooth, defined everywhere.
- **Rational functions** like $\dfrac{1}{x}$: asymptotes where the bottom is zero.
- **Exponentials** $e^x$: always positive, growing faster and faster.
- **Logarithms** $\ln x$: only for $x > 0$, growing slower and slower.
- **Trig functions** $\sin x$, $\cos x$: waves with period $2\pi$.

Two facts worth having ready: $e^x$ and $\ln x$ are inverses ($e^{\ln x} = x$), and $\sin^2 x + \cos^2 x = 1$.`,
      ),
      graph(
        "Compare growth",
        m`Which wins in the long run: $x^3$ (teal), $e^x$ (red) or $\ln x$ (blue)?`,
        {
          fns: [{ expr: "x^3" }, { expr: "e^x" }, { expr: "ln(x)" }],
          x: [-1, 6],
          y: [-3, 60],
        },
      ),
      practice(
        choose(
          m`Which function is defined only for $x > 0$?`,
          [m`$e^x$`, m`$\ln x$`, m`$x^3$`, m`$\sin x$`],
          1,
          m`You can only take the logarithm of a positive number.`,
        ),
        num(
          m`What is $e^{\ln 7}$?`,
          7,
          m`$e^x$ and $\ln x$ undo each other: $e^{\ln 7} = 7$.`,
        ),
        num(
          m`What is the period of $\sin(3x)$? (3 decimal places)`,
          (2 * Math.PI) / 3,
          m`$\dfrac{2\pi}{3} \approx 2.094$.`,
          { tol: 0.002 },
        ),
      ),
    ),
    lesson(
      "limits",
      "Limits",
      "Find limits from graphs, tables and algebra, including the ones that look like 0/0.",
      read(
        "Getting close",
        m`$\lim_{x \to a} f(x) = L$ means: as $x$ gets close to $a$ (from both sides, but not equal to $a$), $f(x)$ gets close to $L$. What happens *at* $a$ doesn't matter.

Often you can just substitute: $\lim_{x\to 2}(x^2 + 1) = 5$. The interesting case is when substituting gives $\tfrac00$, like
$$\lim_{x \to 3}\frac{x^2 - 9}{x - 3}.$$
Factor and cancel: $\dfrac{(x-3)(x+3)}{x-3} = x + 3$ for $x \ne 3$, so the limit is $6$.

**One-sided limits** approach from one side: $x \to a^-$ (from the left) or $x \to a^+$ (from the right). The limit exists only if both sides agree.`,
      ),
      read(
        "Two famous limits, and infinity",
        m`$$\lim_{x\to 0}\frac{\sin x}{x} = 1 \qquad \lim_{x \to \infty}\left(1 + \frac1x\right)^x = e$$

At infinity, divide top and bottom by the highest power: $\lim_{x\to\infty}\dfrac{3x^2+1}{2x^2-x} = \dfrac{3}{2}$.

The **squeeze theorem**: if $g(x) \le f(x) \le h(x)$ and $g$ and $h$ have the same limit $L$, then so does $f$. That's how $x\sin(1/x) \to 0$ as $x \to 0$: it's trapped between $-|x|$ and $|x|$.`,
      ),
      graph(
        "A hole, not a wall",
        m`$\dfrac{\sin x}{x}$ isn't defined at $0$, but the graph heads straight for $1$.`,
        {
          fns: [{ expr: "sin(x)/x" }],
          x: [-12, 12],
          y: [-0.5, 1.3],
          points: [{ x: 0, y: 1, label: "→ 1" }],
        },
      ),
      example(
        "Rationalise",
        m`Find $\lim_{x \to 0}\dfrac{\sqrt{x + 4} - 2}{x}$.`,
        m`Substituting gives $\tfrac00$. Multiply top and bottom by $\sqrt{x+4} + 2$.`,
        m`Top: $(x + 4) - 4 = x$. So the fraction is $\dfrac{x}{x(\sqrt{x+4}+2)} = \dfrac{1}{\sqrt{x+4} + 2}$.`,
        m`Now substitute: $\dfrac{1}{2 + 2} = \dfrac14$.`,
      ),
      practice(
        num(
          m`$\lim_{x \to 4}\dfrac{x^2 - 16}{x - 4}$`,
          8,
          m`$\dfrac{(x-4)(x+4)}{x-4} = x + 4 \to 8$.`,
        ),
        num(
          m`$\lim_{x\to\infty}\dfrac{5x^3 - x}{2x^3 + 7}$`,
          2.5,
          m`Same degree: $\dfrac{5}{2}$.`,
        ),
        num(
          m`$\lim_{x \to 0}\dfrac{\sin 4x}{x}$`,
          4,
          m`$\dfrac{\sin 4x}{x} = 4\cdot\dfrac{\sin 4x}{4x} \to 4 \cdot 1 = 4$.`,
        ),
        choose(
          m`$f(x) = \dfrac{|x|}{x}$. What is $\lim_{x\to 0} f(x)$?`,
          ["1", "−1", "0", "It doesn't exist"],
          3,
          m`From the right it's $1$, from the left $-1$. The sides disagree, so there's no limit.`,
        ),
      ),
    ),
    lesson(
      "continuity",
      "Continuity",
      "Decide where a function is continuous, and use the intermediate value theorem.",
      read(
        "No breaks",
        m`$f$ is **continuous at $a$** when three things hold: $f(a)$ is defined, $\lim_{x\to a} f(x)$ exists, and they're equal. Informally, you can draw the graph there without lifting your pen.

Breaks come in three kinds:
- a **removable** discontinuity (a hole): the limit exists but doesn't match $f(a)$;
- a **jump**: the one-sided limits differ;
- an **infinite** one: a vertical asymptote.

Polynomials, exponentials, sine and cosine are continuous everywhere; rational functions and logs are continuous wherever they're defined.`,
      ),
      read(
        "The intermediate value theorem",
        m`If $f$ is continuous on $[a, b]$ and $N$ is any number between $f(a)$ and $f(b)$, then $f(c) = N$ for some $c$ between $a$ and $b$.

Its favourite use: if $f(a)$ and $f(b)$ have opposite signs, $f$ has a zero in between. For $f(x) = x^3 + x - 1$: $f(0) = -1 < 0$ and $f(1) = 1 > 0$, so there's a root between 0 and 1.`,
      ),
      example(
        "Make it continuous",
        m`For which $k$ is $f(x) = \begin{cases} kx + 1 & x < 2 \\ x^2 - k & x \ge 2\end{cases}$ continuous?`,
        m`Both pieces are continuous, so only $x = 2$ can break. We need the two sides to meet there.`,
        m`From the left: $2k + 1$. From the right (and $f(2)$): $4 - k$.`,
        m`$2k + 1 = 4 - k$ gives $3k = 3$, so $k = 1$.`,
      ),
      practice(
        num(
          m`$f(x) = \dfrac{x^2 - 1}{x - 1}$ for $x \ne 1$. What value should $f(1)$ be given to make it continuous?`,
          2,
          m`$\dfrac{(x-1)(x+1)}{x-1} = x + 1 \to 2$, so set $f(1) = 2$. It was a removable discontinuity.`,
        ),
        choose(
          m`$f$ is continuous on $[0, 3]$ with $f(0) = 5$ and $f(3) = -2$. Which must be true?`,
          [
            m`$f(c) = 0$ for some $c$ in $(0, 3)$`,
            m`$f(1.5) = 1.5$`,
            m`$f$ has a maximum at $0$`,
            m`$f$ is decreasing`,
          ],
          0,
          m`$0$ is between $5$ and $-2$, so by the intermediate value theorem $f$ hits $0$ somewhere in between.`,
        ),
        num(
          m`For which $a$ is $g(x) = \begin{cases} ax^2 & x \le 1 \\ 3x + 1 & x > 1 \end{cases}$ continuous?`,
          4,
          m`At $x = 1$: $a = 3 + 1 = 4$.`,
        ),
      ),
    ),
    lesson(
      "derivative",
      "The derivative",
      "Understand the derivative as a slope and a rate, and find it from the definition.",
      read(
        "The slope of a curve",
        m`The slope between two points on a curve is $\dfrac{f(x+h) - f(x)}{h}$, the slope of a **secant** line. Shrink $h$ to zero and you get the slope of the **tangent**, the **derivative**:
$$f'(x) = \lim_{h \to 0}\frac{f(x+h) - f(x)}{h}.$$

Read it two ways: the slope of the graph at $x$, and the **instantaneous rate of change** of $f$. If $s(t)$ is position, $s'(t)$ is velocity.

A function is **differentiable** where this limit exists. Corners ($|x|$ at $0$), jumps and vertical tangents are where it fails. Differentiable implies continuous, but not the other way round.`,
      ),
      graph(
        "Watch the tangent",
        m`The tangent to $y = x^2$ at $x = 1$ has slope $2$. The dashed curve is the derivative, $2x$: its height is the slope at each point.`,
        {
          fns: [{ expr: "x^2", tangent: 1, derivative: true }],
          x: [-3, 3],
          y: [-2, 6],
        },
      ),
      example(
        "From the definition",
        m`Use the definition to find $f'(x)$ for $f(x) = x^2 + 3x$.`,
        m`$f(x+h) = x^2 + 2xh + h^2 + 3x + 3h$.`,
        m`$f(x+h) - f(x) = 2xh + h^2 + 3h$.`,
        m`Divide by $h$: $2x + h + 3$. Let $h \to 0$: $f'(x) = 2x + 3$.`,
      ),
      lab(
        "Velocity is a derivative",
        m`A ball thrown straight up: the graph shows its **vertical velocity**. Velocity is the derivative of height, so it's the slope of the height graph: positive going up, zero at the top, negative coming down.`,
        {
          sim: "projectile",
          params: { speed: 15, angle: 90, height: 0, g: 9.81, drag: 0 },
          graph: "vy",
        },
        m`Switch the graph to **Height**: where is its slope zero? Check the velocity is zero at the same moment.`,
      ),
      practice(
        expr(
          m`Use the definition to find the derivative of $f(x) = 5x^2$.`,
          "10x",
          m`$\dfrac{5(x+h)^2 - 5x^2}{h} = 10x + 5h \to 10x$.`,
        ),
        num(
          m`The tangent to $y = x^2$ at $x = 3$: what is its slope?`,
          6,
          m`$f'(x) = 2x$, so $f'(3) = 6$.`,
        ),
        choose(
          m`Where is $f(x) = |x - 2|$ not differentiable?`,
          [m`$x = 0$`, m`$x = 2$`, m`$x = -2$`, "Nowhere"],
          1,
          m`It has a corner at $x = 2$: slope $-1$ to the left, $+1$ to the right.`,
        ),
      ),
    ),
    lesson(
      "rules",
      "Differentiation rules",
      "Differentiate with the power, product, quotient and chain rules.",
      read(
        "The rules",
        m`- **Power**: $\dfrac{d}{dx}x^n = nx^{n-1}$
- **Product**: $(fg)' = f'g + fg'$
- **Quotient**: $\left(\dfrac fg\right)' = \dfrac{f'g - fg'}{g^2}$
- **Chain**: $\dfrac{d}{dx}f(g(x)) = f'(g(x))\,g'(x)$

And the derivatives to know: $(e^x)' = e^x$, $(\ln x)' = \dfrac1x$, $(\sin x)' = \cos x$, $(\cos x)' = -\sin x$, $(\tan x)' = \sec^2 x$.

The **chain rule** is the one people forget: differentiate the outside, keep the inside, then multiply by the derivative of the inside. $\dfrac{d}{dx}\sin(x^2) = \cos(x^2)\cdot 2x$.`,
      ),
      example(
        "Rules together",
        m`Differentiate $y = x^2 e^{3x}$.`,
        m`It's a product: $f = x^2$, $g = e^{3x}$.`,
        m`$f' = 2x$; by the chain rule $g' = 3e^{3x}$.`,
        m`$y' = 2x e^{3x} + 3x^2 e^{3x} = xe^{3x}(2 + 3x)$.`,
      ),
      practice(
        expr(m`Differentiate $4x^3 - 2x + 7$.`, "12x^2-2", m`$12x^2 - 2$.`),
        expr(
          m`Differentiate $\sin(5x)$.`,
          "5cos(5x)",
          m`Chain rule: $\cos(5x)\cdot 5$.`,
        ),
        expr(
          m`Differentiate $x\ln x$ (for $x > 0$).`,
          "ln(x)+1",
          m`Product rule: $1\cdot\ln x + x \cdot \dfrac1x = \ln x + 1$.`,
          { domain: [0.2, 5] },
        ),
        expr(
          m`Differentiate $\dfrac{x}{x+1}$.`,
          "1/(x+1)^2",
          m`Quotient rule: $\dfrac{1\cdot(x+1) - x\cdot 1}{(x+1)^2} = \dfrac{1}{(x+1)^2}$.`,
          { domain: [0, 4] },
        ),
        expr(
          m`Differentiate $e^{x^2}$.`,
          "2x e^(x^2)",
          m`Chain rule: $e^{x^2}\cdot 2x$.`,
          { domain: [-1.5, 1.5] },
        ),
      ),
    ),
    lesson(
      "implicit-related",
      "Implicit differentiation and related rates",
      "Differentiate equations in x and y, and solve related-rates problems.",
      read(
        "When y isn't on its own",
        m`For a curve like $x^2 + y^2 = 25$, differentiate both sides with respect to $x$, treating $y$ as a function of $x$, so every $y$ term picks up a factor $\dfrac{dy}{dx}$ by the chain rule:
$$2x + 2y\frac{dy}{dx} = 0 \quad\Rightarrow\quad \frac{dy}{dx} = -\frac{x}{y}.$$

**Related rates** use the same idea with time: if two quantities are linked by an equation, differentiate it with respect to $t$ to link their rates. Steps: draw it, name the variables, write the equation, differentiate, *then* substitute the numbers.`,
      ),
      example(
        "A sliding ladder",
        m`A 10 m ladder slides down a wall. Its foot moves away at 1 m/s. How fast is the top sliding down when the foot is 6 m from the wall?`,
        m`Foot at $x$, top at height $y$: $x^2 + y^2 = 100$.`,
        m`Differentiate in $t$: $2x\dfrac{dx}{dt} + 2y\dfrac{dy}{dt} = 0$.`,
        m`When $x = 6$, $y = 8$. So $2(6)(1) + 2(8)\dfrac{dy}{dt} = 0$, giving $\dfrac{dy}{dt} = -\dfrac{6}{8} = -0.75$.`,
        m`The top slides down at $0.75$ m/s.`,
      ),
      practice(
        num(
          m`On $x^2 + y^2 = 25$, what is $\dfrac{dy}{dx}$ at $(3, 4)$?`,
          -0.75,
          m`$\dfrac{dy}{dx} = -\dfrac{x}{y} = -\dfrac34$.`,
        ),
        num(
          m`On $xy = 6$, what is $\dfrac{dy}{dx}$ at $(2, 3)$?`,
          -1.5,
          m`$y + x\dfrac{dy}{dx} = 0$, so $\dfrac{dy}{dx} = -\dfrac{y}{x} = -\dfrac32$.`,
        ),
        num(
          m`A circle's radius grows at 2 cm/s. How fast is its area growing when $r = 5$ cm? (cm²/s, 2 decimal places)`,
          20 * Math.PI,
          m`$A = \pi r^2$, so $\dfrac{dA}{dt} = 2\pi r\dfrac{dr}{dt} = 2\pi(5)(2) = 20\pi \approx 62.83$.`,
          { tol: 0.05, unit: "cm²/s" },
        ),
      ),
    ),
    lesson(
      "curve-sketching",
      "Curve sketching",
      "Use the first and second derivatives to find where a graph rises, falls, peaks and bends.",
      read(
        "What the derivatives tell you",
        m`- $f' > 0$: $f$ is **increasing**; $f' < 0$: **decreasing**.
- **Critical points** are where $f' = 0$ or $f'$ doesn't exist. A local max or min can only happen there.
- **First derivative test**: if $f'$ changes from $+$ to $-$, it's a local max; $-$ to $+$, a local min.
- $f'' > 0$: **concave up** (holds water); $f'' < 0$: **concave down**. An **inflection point** is where concavity changes.
- **Second derivative test**: at a critical point, $f'' > 0$ means a min, $f'' < 0$ a max.`,
      ),
      graph(
        "A cubic, with its derivative",
        m`$f(x) = x^3 - 3x$ (solid) and $f'(x) = 3x^2 - 3$ (dashed). Where the dashed curve crosses zero, $f$ turns round.`,
        {
          fns: [{ expr: "x^3 - 3x", derivative: true }],
          x: [-3, 3],
          y: [-4, 4],
          points: [
            { x: -1, y: 2, label: "max" },
            { x: 1, y: -2, label: "min" },
          ],
        },
      ),
      example(
        "Sketch a cubic",
        m`Find the local extrema and inflection point of $f(x) = x^3 - 3x$.`,
        m`$f'(x) = 3x^2 - 3 = 3(x-1)(x+1)$: critical points $x = \pm 1$.`,
        m`$f''(x) = 6x$: $f''(-1) = -6 < 0$ (local max, $f(-1) = 2$); $f''(1) = 6 > 0$ (local min, $f(1) = -2$).`,
        m`$f'' = 0$ at $x = 0$ and changes sign there: an inflection point at $(0, 0)$.`,
      ),
      practice(
        num(
          m`$f(x) = x^2 - 6x + 1$. At what $x$ is its minimum?`,
          3,
          m`$f'(x) = 2x - 6 = 0$ at $x = 3$, and $f'' = 2 > 0$.`,
        ),
        num(
          m`$g(x) = x^3 - 12x$. What is the $x$-coordinate of its local **maximum**?`,
          -2,
          m`$g'(x) = 3x^2 - 12 = 0$ at $x = \pm 2$. $g''(x) = 6x$, negative at $x = -2$: a max.`,
        ),
        num(
          m`Where is the inflection point of $h(x) = x^3 - 6x^2 + 2$? Give $x$.`,
          2,
          m`$h''(x) = 6x - 12 = 0$ at $x = 2$, and it changes sign there.`,
        ),
      ),
    ),
    lesson(
      "optimisation",
      "Optimisation",
      "Set up and solve problems that ask for the biggest or smallest value.",
      read(
        "A recipe",
        m`1. Draw it and name the quantities.
2. Write the thing to maximise or minimise as a function.
3. Use the constraint to cut it down to **one** variable.
4. Find the critical points, **and check the endpoints** of the allowed interval.
5. Answer the question that was asked (with units).

On a closed interval, the biggest and smallest values are always at a critical point or an endpoint.`,
      ),
      example(
        "The biggest pen",
        m`100 m of fence makes a rectangle against a wall (so only three sides need fence). What's the largest area?`,
        m`Sides $x$ (two of them) and $y$: $2x + y = 100$, so $y = 100 - 2x$.`,
        m`Area $A(x) = x(100 - 2x) = 100x - 2x^2$ for $0 \le x \le 50$.`,
        m`$A'(x) = 100 - 4x = 0$ at $x = 25$; $A'' = -4 < 0$, a max. The endpoints give $A = 0$.`,
        m`So $x = 25$, $y = 50$, and the area is $1250$ m².`,
      ),
      lab(
        "The best launch angle",
        m`Without air resistance, the range of a launch from the ground is $R(\theta) = \dfrac{v^2\sin 2\theta}{g}$. $R'(\theta) = \dfrac{2v^2\cos 2\theta}{g} = 0$ when $2\theta = 90^\circ$: the best angle is $45^\circ$. Try angles either side and compare the ranges.`,
        {
          sim: "projectile",
          params: { speed: 18, angle: 45, height: 0, g: 9.81, drag: 0 },
          graph: "y",
        },
        m`Now turn on air resistance. Is $45^\circ$ still best? (It isn't: drag makes a slightly lower angle go further.)`,
      ),
      practice(
        num(
          m`Two positive numbers add to 20. What's the largest their product can be?`,
          100,
          m`$P = x(20 - x)$, $P' = 20 - 2x = 0$ at $x = 10$: $P = 100$.`,
        ),
        num(
          m`A box with a square base and no lid holds 32 m³. What base side length uses the least material? (m)`,
          4,
          m`Base $x$, height $\dfrac{32}{x^2}$. Area $S = x^2 + \dfrac{128}{x}$. $S' = 2x - \dfrac{128}{x^2} = 0$ gives $x^3 = 64$, $x = 4$.`,
          { unit: "m" },
        ),
        num(
          m`What is the largest value of $f(x) = x^3 - 3x$ on $[0, 3]$?`,
          18,
          m`Critical point in the interval: $x = 1$, $f(1) = -2$. Endpoints: $f(0) = 0$, $f(3) = 18$. The largest is $18$, at an endpoint.`,
        ),
      ),
    ),
    lesson(
      "approximation-lhopital",
      "Linear approximation and L'Hôpital's rule",
      "Estimate with tangent lines and Newton's method, and evaluate 0/0 and ∞/∞ limits.",
      read(
        "Tangent lines as estimates",
        m`Near $x = a$, a curve is almost its tangent line:
$$f(x) \approx f(a) + f'(a)(x - a).$$
So $\sqrt{4.1} \approx 2 + \tfrac14(0.1) = 2.025$ (the true value is $2.02485\ldots$).

**Newton's method** turns that into a root-finder: start at a guess $x_0$ and repeat
$$x_{n+1} = x_n - \frac{f(x_n)}{f'(x_n)},$$
which slides down the tangent line to where it hits zero. It usually homes in very fast.`,
      ),
      read(
        "L'Hôpital's rule",
        m`If $\lim \dfrac{f(x)}{g(x)}$ gives $\tfrac00$ or $\tfrac{\infty}{\infty}$, then
$$\lim \frac{f(x)}{g(x)} = \lim \frac{f'(x)}{g'(x)}$$
(if the right side exists). Differentiate top and bottom **separately**, not with the quotient rule. Other forms like $0\cdot\infty$ or $1^\infty$ can be rewritten into one of those two first.`,
      ),
      example(
        "L'Hôpital twice",
        m`Find $\lim_{x\to 0}\dfrac{e^x - 1 - x}{x^2}$.`,
        m`$\tfrac00$: differentiate top and bottom: $\dfrac{e^x - 1}{2x}$. Still $\tfrac00$.`,
        m`Again: $\dfrac{e^x}{2} \to \dfrac12$.`,
      ),
      practice(
        num(
          m`Use a tangent line at $x = 9$ to estimate $\sqrt{9.2}$. (4 decimal places)`,
          3 + 0.2 / 6,
          m`$f'(x) = \dfrac{1}{2\sqrt x}$, $f'(9) = \tfrac16$. $\sqrt{9.2} \approx 3 + \tfrac16(0.2) \approx 3.0333$.`,
          { tol: 0.0005 },
        ),
        num(
          m`$\lim_{x\to 0}\dfrac{1 - \cos x}{x^2}$`,
          0.5,
          m`L'Hôpital: $\dfrac{\sin x}{2x} \to \dfrac12$.`,
        ),
        num(
          m`$\lim_{x\to\infty}\dfrac{\ln x}{x}$`,
          0,
          m`L'Hôpital: $\dfrac{1/x}{1} \to 0$. Logs grow slower than any power.`,
        ),
        num(
          m`Newton's method on $f(x) = x^2 - 2$ from $x_0 = 1$: what is $x_1$?`,
          1.5,
          m`$x_1 = 1 - \dfrac{1 - 2}{2} = 1.5$. (Then $x_2 = 1.41\overline{6}$, already close to $\sqrt2$.)`,
        ),
      ),
    ),
    lesson(
      "antiderivatives",
      "Antiderivatives",
      "Find antiderivatives and solve simple initial-value problems.",
      read(
        "Running it backwards",
        m`An **antiderivative** of $f$ is a function $F$ with $F' = f$. Since constants differentiate to zero, there's a whole family: $F(x) + C$. We write
$$\int f(x)\,dx = F(x) + C.$$

The power rule runs backwards: $\displaystyle\int x^n\,dx = \frac{x^{n+1}}{n+1} + C$ for $n \ne -1$, and $\displaystyle\int \frac1x\,dx = \ln|x| + C$.

Also: $\int e^x\,dx = e^x + C$, $\int \cos x\,dx = \sin x + C$, $\int \sin x\,dx = -\cos x + C$.

An **initial-value problem** gives you one point, which pins down $C$.`,
      ),
      example(
        "Pin down C",
        m`Find $f$ if $f'(x) = 6x^2 - 4$ and $f(1) = 5$.`,
        m`$f(x) = 2x^3 - 4x + C$.`,
        m`$f(1) = 2 - 4 + C = 5$, so $C = 7$.`,
        m`$f(x) = 2x^3 - 4x + 7$.`,
      ),
      lab(
        "From acceleration to position",
        m`Gravity gives a constant acceleration $a = -g$. Integrate once for velocity, $v = v_0 - gt$; again for height, $y = y_0 + v_0 t - \tfrac12 g t^2$. The lab's graph of vertical velocity is the straight line you'd expect.`,
        {
          sim: "projectile",
          params: { speed: 12, angle: 90, height: 10, g: 9.81, drag: 0 },
          graph: "vy",
        },
      ),
      practice(
        expr(
          m`Find an antiderivative of $3x^2 + 4x$ (any constant is fine).`,
          "x^3+2x^2",
          m`$x^3 + 2x^2 + C$.`,
          { upToConstant: true },
        ),
        expr(
          m`$\displaystyle\int \left(\cos x + e^x\right)dx$ (leave out $+C$).`,
          "sin(x)+e^x",
          m`$\sin x + e^x + C$.`,
          { upToConstant: true },
        ),
        num(
          m`A ball is thrown up at 20 m/s from the ground, with $g = 10$ m/s². What is its greatest height? (m)`,
          20,
          m`$v = 20 - 10t = 0$ at $t = 2$; $y = 20t - 5t^2 = 40 - 20 = 20$ m.`,
          { unit: "m" },
        ),
      ),
    ),
    lesson(
      "definite-integral",
      "The definite integral",
      "Approximate areas with Riemann sums and read the definite integral as signed area.",
      read(
        "Adding up thin strips",
        m`To find the area under $y = f(x)$ from $a$ to $b$, cut $[a, b]$ into $n$ strips of width $\Delta x = \dfrac{b-a}{n}$, make each a rectangle, and add:
$$\sum_{i=1}^{n} f(x_i^*)\,\Delta x.$$
Using the left end, right end or midpoint of each strip gives the **left**, **right** or **midpoint** sum. As $n \to \infty$ they all approach the **definite integral**
$$\int_a^b f(x)\,dx.$$

It's **signed** area: parts below the $x$-axis count as negative. Useful facts: $\int_a^a f = 0$, $\int_b^a f = -\int_a^b f$, and $\int_a^b f + \int_b^c f = \int_a^c f$.`,
      ),
      graph(
        "Area under a curve",
        m`The shaded region is $\displaystyle\int_0^2 x^2\,dx = \frac83$.`,
        {
          fns: [{ expr: "x^2", area: { a: 0, b: 2 } }],
          x: [-1, 3],
          y: [-1, 6],
        },
      ),
      example(
        "A right sum",
        m`Estimate $\int_0^2 x^2\,dx$ with a right Riemann sum of 4 strips.`,
        m`$\Delta x = 0.5$; right ends $0.5, 1, 1.5, 2$.`,
        m`Sum: $0.5(0.25 + 1 + 2.25 + 4) = 0.5(7.5) = 3.75$.`,
        m`The true value is $\tfrac83 \approx 2.667$. The right sum overestimates because $x^2$ is increasing.`,
      ),
      practice(
        num(
          m`Left Riemann sum of $f(x) = x$ on $[0, 4]$ with 4 strips.`,
          6,
          m`$\Delta x = 1$; left ends $0, 1, 2, 3$: sum $= 6$. (The exact area is 8.)`,
        ),
        num(
          m`$\displaystyle\int_{-2}^{2} x^3\,dx$`,
          0,
          m`$x^3$ is odd: the area below the axis on the left cancels the area above on the right.`,
        ),
        num(
          m`If $\int_0^3 f = 5$ and $\int_3^7 f = 2$, what is $\int_0^7 f$?`,
          7,
          m`$5 + 2 = 7$.`,
        ),
      ),
    ),
    lesson(
      "ftc",
      "The fundamental theorem of calculus",
      "Evaluate definite integrals with antiderivatives, and use u-substitution.",
      read(
        "The bridge",
        m`The **fundamental theorem** joins derivatives and integrals:

**Part 1.** $\dfrac{d}{dx}\displaystyle\int_a^x f(t)\,dt = f(x)$. Accumulating area and then asking how fast it grows gives back $f$.

**Part 2.** If $F' = f$, then
$$\int_a^b f(x)\,dx = F(b) - F(a).$$
No more Riemann sums: find an antiderivative and subtract.`,
      ),
      read(
        "u-substitution",
        m`The chain rule backwards. When an integral contains a function and its derivative, set $u$ = the inside function:
$$\int 2x\cos(x^2)\,dx \quad u = x^2,\ du = 2x\,dx \quad = \int \cos u\,du = \sin(x^2) + C.$$
For a definite integral, change the limits to $u$-values too.`,
      ),
      example(
        "Area, exactly",
        m`Evaluate $\displaystyle\int_1^3 (3x^2 - 2x)\,dx$.`,
        m`Antiderivative: $F(x) = x^3 - x^2$.`,
        m`$F(3) - F(1) = (27 - 9) - (1 - 1) = 18$.`,
      ),
      practice(
        num(
          m`$\displaystyle\int_0^2 x^2\,dx$ (3 decimal places)`,
          8 / 3,
          m`$\left[\dfrac{x^3}{3}\right]_0^2 = \dfrac83 \approx 2.667$.`,
          { tol: 0.002 },
        ),
        num(
          m`$\displaystyle\int_0^{\pi} \sin x\,dx$`,
          2,
          m`$[-\cos x]_0^\pi = 1 - (-1) = 2$.`,
        ),
        expr(
          m`$\dfrac{d}{dx}\displaystyle\int_0^{x} \sqrt{1 + t^3}\,dt$`,
          "sqrt(1+x^3)",
          m`By part 1, it's the integrand at $x$: $\sqrt{1 + x^3}$.`,
          { domain: [0, 3] },
        ),
        num(
          m`$\displaystyle\int_0^1 2x(x^2+1)^3\,dx$ (use $u = x^2 + 1$)`,
          3.75,
          m`$u$ runs from 1 to 2: $\displaystyle\int_1^2 u^3\,du = \left[\frac{u^4}{4}\right]_1^2 = 4 - \frac14 = 3.75$.`,
        ),
        written(
          m`Explain in a sentence or two why $\int_a^b f'(x)\,dx = f(b) - f(a)$ makes sense if $f$ is position and $f'$ is velocity.`,
          m`Adding up velocity times small time steps adds up all the small changes in position, which is the total change in position, $f(b) - f(a)$.`,
          m`Velocity × time is distance moved. Adding velocity over many tiny time intervals adds up every small change in position, so the total is the net change: where you end minus where you started, $f(b) - f(a)$.`,
        ),
      ),
    ),
  ],
};
