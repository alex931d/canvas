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

/** Chapter 4: integration. */
export const CH4 = chapter(
  "integration",
  "Integration",
  "Undoing derivatives, the substitution method, area as a limit of sums, the definite integral and the fundamental theorem that links it all to derivatives, and the average value of a function.",

  lesson(
    "antiderivatives",
    "Antiderivatives and the indefinite integral",
    "Find antiderivatives with the basic rules, understand the + C, and solve initial-value problems.",
    read(
      "Running differentiation backwards",
      m`Differentiation takes a function and gives its rate of change. Very often you know the rate and want the function: you know a car's velocity at every moment and want its position, or a population's growth rate and want the population. That's the reverse problem.

$F$ is an **antiderivative** of $f$ on an interval if $F'(x) = f(x)$ there. $x^3$ is an antiderivative of $3x^2$. So is $x^3 + 5$, and $x^3 - \pi$: adding a constant doesn't change a derivative.

The last chapter's mean-value theorem showed that's the only freedom: two antiderivatives of the same function on an interval differ by a constant. So **every** antiderivative of $3x^2$ is $x^3 + C$ for some constant $C$. This whole family is written with the **indefinite integral** sign:
$$\int 3x^2\,dx = x^3 + C.$$
The $\int$ is an elongated S (for "sum", which will make sense two lessons from now), $3x^2$ is the **integrand**, $dx$ says the variable is $x$, and $C$ is the **constant of integration**. Leaving off the $+C$ is a genuine mistake, not just a missing decoration: it throws away all the other answers.`,
    ),
    read(
      "The basic rules",
      m`Every derivative rule, read backwards, is an integration rule. You can always check an answer by differentiating it.

**Power rule** (for $n \ne -1$):
$$\int x^n\,dx = \frac{x^{n + 1}}{n + 1} + C.$$
Raise the power by one and divide by the new power. So $\int x^4\,dx = \frac{x^5}{5} + C$ and $\int \frac{1}{\sqrt x}\,dx = \int x^{-1/2}\,dx = \frac{x^{1/2}}{1/2} + C = 2\sqrt x + C$. (The case $n = -1$, $\int \frac1x\,dx$, gives a logarithm: the last chapter.)

**Constants and sums** come out and split up, just as for derivatives:
$$\int [c f + g]\,dx = c\int f\,dx + \int g\,dx.$$
So polynomials integrate term by term: $\int (6x^2 - 4x + 3)\,dx = 2x^3 - 2x^2 + 3x + C$.

**Trigonometric functions**, from the derivatives of chapter 2:
$$\int \cos x\,dx = \sin x + C, \qquad \int \sin x\,dx = -\cos x + C, \qquad \int \sec^2 x\,dx = \tan x + C.$$
Watch the signs: the derivative of $\cos$ is $-\sin$, so the antiderivative of $\sin$ is $-\cos$.

There's **no product rule** for integrals: $\int x\cos x\,dx$ isn't $\int x\,dx\cdot\int\cos x\,dx$. Simplify first where you can: $\int x(x + 1)\,dx = \int (x^2 + x)\,dx$.`,
    ),
    read(
      "Initial-value problems",
      m`The $+C$ is pinned down by one extra fact: a value of the function at some point. Finding $y$ from $\frac{dy}{dx} = f(x)$ and one value $y(x_0) = y_0$ is an **initial-value problem**, the simplest kind of differential equation.

Example: $\frac{dy}{dx} = 6x^2 + 1$ and $y(1) = 5$. Integrate: $y = 2x^3 + x + C$. Then $5 = 2 + 1 + C$, so $C = 2$ and $y = 2x^3 + x + 2$.

The same goes for motion. Acceleration integrates to velocity, and velocity to position, with one constant each time, fixed by the initial velocity and position. A ball thrown upward at 15 m/s from 2 m above the ground, with gravity's acceleration $a = -9.8$ m/s²:
$$v(t) = -9.8t + 15, \qquad s(t) = -4.9t^2 + 15t + 2.$$
The constants are just the starting velocity and height. The ball peaks when $v = 0$, at $t = \frac{15}{9.8} \approx 1.53$ s.

Graphically, $\int f\,dx$ is a family of curves, each a vertical shift of the others, all with the same slopes. The initial condition picks the one through a given point.`,
    ),
    graph(
      "A family of antiderivatives",
      m`$y = x^2 + C$ for one value of $C$: every member has the same slope $2x$ at each $x$. Move $C$ (the slider $c$) to pick the curve through $(1, 4)$.`,
      {
        fns: [{ expr: "x^2 + c" }],
        params: [{ name: "c", value: 0, min: -4, max: 6 }],
        x: [-4, 4],
        y: [-4, 12],
        points: [{ x: 1, y: 4, label: "(1, 4)" }],
      },
      m`Which $C$ puts the curve through $(1, 4)$?`,
    ),
    example(
      "Rewrite, then integrate",
      m`Find $\displaystyle\int \frac{x^3 + 2\sqrt x}{x}\,dx$.`,
      m`Divide each term by $x$: $x^2 + 2x^{-1/2}$.`,
      m`Integrate term by term: $\dfrac{x^3}{3} + 2\cdot\dfrac{x^{1/2}}{1/2} + C = \dfrac{x^3}{3} + 4\sqrt x + C$.`,
      m`Check: the derivative is $x^2 + \dfrac{2}{\sqrt x}$, which is the integrand.`,
    ),
    practice(
      expr(
        m`$\displaystyle\int (4x^3 - 2x)\,dx = ?$ (any constant is fine)`,
        "x^4 - x^2",
        m`Term by term.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int \frac{1}{x^2}\,dx = ?$`,
        "-1/x",
        m`$\int x^{-2}\,dx = \frac{x^{-1}}{-1}$.`,
        { upToConstant: true, domain: [0.5, 3] },
      ),
      num(
        m`$y' = 2x$ and $y(2) = 7$. What is $y(0)$?`,
        3,
        m`$y = x^2 + C$, $7 = 4 + C$, so $C = 3$.`,
      ),
    ),
    quiz(
      expr(
        m`$\displaystyle\int \left(x^2 + 3\cos x\right)dx = ?$`,
        "x^3/3 + 3sin(x)",
        m`$\frac{x^3}{3} + 3\sin x + C$.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int 6\sqrt{x}\,dx = ?$`,
        "4x^(3/2)",
        m`$6\cdot\frac{x^{3/2}}{3/2}$.`,
        { upToConstant: true, domain: [0.5, 3] },
      ),
      expr(
        m`$\displaystyle\int \sin x\,dx = ?$`,
        "-cos(x)",
        m`Since $(-\cos x)' = \sin x$.`,
        { upToConstant: true },
      ),
      num(
        m`$f'(x) = 3x^2 - 4$ and $f(0) = 1$. What is $f(2)$?`,
        1,
        m`$f = x^3 - 4x + 1$: $8 - 8 + 1$.`,
      ),
      num(
        m`A car accelerates at $a = 2$ m/s² from rest. How far (m) has it gone after 5 s?`,
        25,
        m`$v = 2t$, $s = t^2$ (starting at 0): $25$ m.`,
      ),
      choose(
        m`Why does an indefinite integral need $+C$?`,
        [
          m`antiderivatives of the same function can differ by any constant`,
          m`to make the answer look complete`,
          m`because integrals are approximate`,
        ],
        0,
        m`Constants have derivative 0.`,
      ),
    ),
  ),

  lesson(
    "substitution",
    "Integration by substitution",
    "Undo the chain rule: spot an inside function and its derivative, and change variables to integrate.",
    read(
      "The chain rule in reverse",
      m`The chain rule says $\frac{d}{dx}F(g(x)) = F'(g(x))\,g'(x)$. Read backwards:
$$\int f(g(x))\,g'(x)\,dx = F(g(x)) + C \quad\text{where } F' = f.$$
So whenever an integrand looks like **a function of some inside expression, times the derivative of that inside expression**, you can integrate it.

The bookkeeping that makes this painless is **substitution**. Let $u = g(x)$, the inside. Then $\frac{du}{dx} = g'(x)$, which we write as $du = g'(x)\,dx$. Swap everything over to $u$:
$$\int 2x\cos(x^2)\,dx \quad\xrightarrow{u = x^2,\ du = 2x\,dx}\quad \int \cos u\,du = \sin u + C = \sin(x^2) + C.$$
The $2x\,dx$ was exactly $du$, so the $x$'s vanish completely. That's the sign the substitution worked.

Always finish by putting $x$ back: the answer to a question about $x$ is a function of $x$.`,
    ),
    read(
      "Choosing u, and fixing constants",
      m`Good choices for $u$:

- the inside of a power: $\int x(x^2 + 1)^5\,dx$, $u = x^2 + 1$;
- the inside of a root: $\int \frac{x}{\sqrt{x^2 + 4}}\,dx$, $u = x^2 + 4$;
- the inside of a trig function: $\int \sin(5x)\,dx$, $u = 5x$;
- a function whose derivative is also there: $\int \sin^3 x\cos x\,dx$, $u = \sin x$.

Often the derivative is there **up to a constant factor**, and that's fine. For $\int x(x^2 + 1)^5\,dx$, $du = 2x\,dx$, but we only have $x\,dx = \frac12du$:
$$\int (x^2 + 1)^5\,x\,dx = \frac12\int u^5\,du = \frac{u^6}{12} + C = \frac{(x^2 + 1)^6}{12} + C.$$
A constant can be moved outside the integral, but a variable can't: if the leftover factor is $x$ rather than a number, this $u$ won't work as it stands.

Linear insides are so common they deserve a rule of their own: $\int f(ax + b)\,dx = \frac1a F(ax + b) + C$. So $\int \cos(3x)\,dx = \frac13\sin 3x + C$ and $\int (2x - 1)^7\,dx = \frac{(2x - 1)^8}{16} + C$.`,
    ),
    read(
      "When substitution doesn't apply",
      m`Substitution undoes the chain rule and nothing else. It fails when the derivative of the inside is missing:
$$\int \cos(x^2)\,dx$$
has $u = x^2$, $du = 2x\,dx$, but there's no $x$ to pair with $dx$. You can't create it. In fact this integral has no formula in terms of the usual functions at all, although it certainly exists (it's a perfectly good area). Calculus II has more techniques, and some integrals still need numerical methods.

Some integrals need a little algebra after substituting. For $\int x\sqrt{x + 1}\,dx$, let $u = x + 1$, so $x = u - 1$ and $dx = du$:
$$\int (u - 1)\sqrt u\,du = \int (u^{3/2} - u^{1/2})\,du = \frac25u^{5/2} - \frac23u^{3/2} + C,$$
then put $u = x + 1$ back.

You can always check a substitution answer by differentiating it with the chain rule: you should get the original integrand back.`,
    ),
    graph(
      "Check by differentiating",
      m`The blue curve is $\frac{(x^2 + 1)^3}{6}$, an antiderivative found by substitution. Its derivative, drawn by the graph, is the integrand $x(x^2 + 1)^2$.`,
      {
        fns: [{ expr: "(x^2 + 1)^3/6", derivative: true }],
        x: [-2, 2],
        y: [-6, 12],
      },
    ),
    example(
      "A substitution with a constant to fix",
      m`Find $\displaystyle\int \frac{x^2}{\sqrt{x^3 + 5}}\,dx$.`,
      m`Let $u = x^3 + 5$, so $du = 3x^2\,dx$ and $x^2\,dx = \tfrac13du$.`,
      m`$\displaystyle\int \frac{1}{\sqrt u}\cdot\frac13du = \frac13\int u^{-1/2}\,du = \frac13\cdot 2u^{1/2} + C$.`,
      m`So the answer is $\tfrac23\sqrt{x^3 + 5} + C$.`,
    ),
    practice(
      expr(
        m`$\displaystyle\int 2x(x^2 + 3)^4\,dx = ?$`,
        "(x^2 + 3)^5/5",
        m`$u = x^2 + 3$: $\int u^4\,du$.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int \sin(4x)\,dx = ?$`,
        "-cos(4x)/4",
        m`$\frac14\int\sin u\,du$ with $u = 4x$.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int \cos x\,\sin^2 x\,dx = ?$`,
        "sin(x)^3/3",
        m`$u = \sin x$, $du = \cos x\,dx$.`,
        { upToConstant: true },
      ),
    ),
    quiz(
      expr(
        m`$\displaystyle\int (3x - 1)^4\,dx = ?$`,
        "(3x - 1)^5/15",
        m`$\frac13\cdot\frac{(3x - 1)^5}{5}$.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int \frac{x}{\sqrt{x^2 + 1}}\,dx = ?$`,
        "sqrt(x^2 + 1)",
        m`$u = x^2 + 1$: $\frac12\int u^{-1/2}\,du = \sqrt u$.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int x\cos(x^2)\,dx = ?$`,
        "sin(x^2)/2",
        m`$u = x^2$, $x\,dx = \frac12du$.`,
        { upToConstant: true },
      ),
      expr(
        m`$\displaystyle\int \sec^2(2x)\,dx = ?$`,
        "tan(2x)/2",
        m`$\frac12\tan u$.`,
        { upToConstant: true, domain: [-0.7, 0.7] },
      ),
      choose(
        m`Which integral does a simple substitution **not** handle?`,
        [
          m`$\int \cos(x^2)\,dx$`,
          m`$\int x\cos(x^2)\,dx$`,
          m`$\int \cos(2x)\,dx$`,
        ],
        0,
        m`There's no $x$ to go with $dx$.`,
      ),
    ),
  ),

  lesson(
    "area-sums",
    "Area as a limit of sums",
    "Write sums in sigma notation, approximate an area with rectangles, and see the exact area as a limit.",
    read(
      "The area problem",
      m`The second big question of calculus: **what is the area under a curve?** For rectangles and triangles we have formulas; for the region under $y = x^2$ from 0 to 1 we don't.

The plan mirrors the tangent problem. There, we approximated a tangent by secants and took a limit. Here, approximate the area by **rectangles** and take a limit.

Split $[a, b]$ into $n$ strips of equal width
$$\Delta x = \frac{b - a}{n}.$$
On each strip put a rectangle whose height is the value of $f$ at some point of the strip: the left end, the right end, or the midpoint. Add up the rectangles' areas, $f(x_k)\Delta x$. As $n$ grows the rectangles get thinner, the jagged tops hug the curve more and more closely, and the total closes in on the true area.

For $f(x) = x^2$ on $[0, 1]$ with 4 strips and right endpoints:
$$\tfrac14\left(\tfrac1{16} + \tfrac4{16} + \tfrac9{16} + \tfrac{16}{16}\right) = \tfrac{30}{64} \approx 0.469.$$
With left endpoints you get $\frac{14}{64} \approx 0.219$. The true area is between them; we'll see it is exactly $\frac13$.`,
    ),
    read(
      "Sigma notation",
      m`Sums with many terms are written compactly with **sigma notation**:
$$\sum_{k = 1}^{n} a_k = a_1 + a_2 + \cdots + a_n.$$
$k$ is the **index**, running from the bottom value to the top one. For example
$$\sum_{k = 1}^{4} k^2 = 1 + 4 + 9 + 16 = 30, \qquad \sum_{k = 1}^{5} 2 = 10.$$

Sums behave like integrals: constants come out, and sums split, $\sum (ca_k + b_k) = c\sum a_k + \sum b_k$.

Three formulas let you add up the sums that rectangles produce:
$$\sum_{k = 1}^{n} k = \frac{n(n + 1)}{2}, \qquad \sum_{k = 1}^{n} k^2 = \frac{n(n + 1)(2n + 1)}{6}, \qquad \sum_{k = 1}^{n} k^3 = \left[\frac{n(n + 1)}{2}\right]^2.$$
The first is the famous one: $1 + 2 + \cdots + 100 = 5050$, by pairing the first and last terms, the second and second-last, and so on.

With them, the right-endpoint sum for $x^2$ on $[0, 1]$, where $x_k = \frac{k}{n}$ and $\Delta x = \frac1n$, becomes
$$\sum_{k = 1}^{n}\left(\frac kn\right)^2\frac1n = \frac{1}{n^3}\cdot\frac{n(n + 1)(2n + 1)}{6} \to \frac{2}{6} = \frac13 \text{ as } n \to \infty.$$`,
    ),
    read(
      "Riemann sums and net area",
      m`The rectangles don't have to use left or right ends, or equal widths. Any sum of the form
$$\sum_{k = 1}^{n} f(x_k^*)\,\Delta x_k,$$
with $x_k^*$ any point in the $k$th strip, is a **Riemann sum**. For a continuous function they all close in on the same number as the strips get thinner, which is what makes the area well defined.

When $f$ dips below the axis, $f(x_k^*)\Delta x$ is negative, so the sum counts area below the axis **negatively**. The limit is the **net signed area**: area above the axis minus area below. For $\sin x$ on $[0, 2\pi]$ the hump above and the hump below cancel exactly, and the net area is 0.

Some practical points:
- Left sums **underestimate** an increasing function and right sums overestimate it; for a decreasing function it's the other way round.
- **Midpoint** sums are usually much more accurate than either.
- More strips always help, at the cost of more arithmetic, which is what computers are for.`,
    ),
    graph(
      "Area under a curve",
      m`The shaded region is under $y = x^2$ from 0 to 1. The rectangle sums close in on its area, $\frac13$, and the next lesson gets that number in one line.`,
      {
        fns: [{ expr: "x^2", area: { a: 0, b: 1 } }],
        x: [-0.5, 2],
        y: [-0.5, 4],
      },
    ),
    example(
      "A rectangle estimate",
      m`Estimate the area under $f(x) = \dfrac1x$ on $[1, 3]$ with 4 strips and midpoints.`,
      m`$\Delta x = \frac{3 - 1}{4} = \frac12$. The midpoints are $1.25, 1.75, 2.25, 2.75$.`,
      m`Sum: $\tfrac12\left(\tfrac{1}{1.25} + \tfrac{1}{1.75} + \tfrac{1}{2.25} + \tfrac{1}{2.75}\right) = \tfrac12(0.8 + 0.571 + 0.444 + 0.364) \approx 1.090$.`,
      m`The true area is $\ln 3 \approx 1.0986$ (you'll see why in the last chapter), so four strips already give two good digits.`,
    ),
    practice(
      num(
        m`$\displaystyle\sum_{k = 1}^{5} (2k + 1) = ?$`,
        35,
        m`$3 + 5 + 7 + 9 + 11$.`,
      ),
      num(
        m`$\displaystyle\sum_{k = 1}^{20} k = ?$`,
        210,
        m`$\frac{20\cdot 21}{2}$.`,
      ),
      num(
        m`Left-endpoint sum for $f(x) = x$ on $[0, 4]$ with 4 strips?`,
        6,
        m`Width 1, heights $0, 1, 2, 3$.`,
      ),
    ),
    quiz(
      num(
        m`$\displaystyle\sum_{k = 1}^{10} k^2 = ?$`,
        385,
        m`$\frac{10\cdot 11\cdot 21}{6}$.`,
      ),
      num(
        m`Right-endpoint sum for $f(x) = x^2$ on $[0, 2]$ with 2 strips?`,
        5,
        m`Width 1, heights $f(1) = 1$ and $f(2) = 4$.`,
      ),
      num(
        m`Midpoint sum for $f(x) = x^2$ on $[0, 2]$ with 2 strips?`,
        2.5,
        m`Heights $f(0.5) = 0.25$ and $f(1.5) = 2.25$, width 1.`,
      ),
      choose(
        m`For an increasing function, a left-endpoint sum…`,
        [
          m`underestimates the area`,
          m`overestimates the area`,
          m`is always exact`,
        ],
        0,
        m`Each rectangle uses the lowest height on its strip.`,
      ),
      num(
        m`What is the net signed area between $y = \sin x$ and the axis on $[0, 2\pi]$?`,
        0,
        m`The parts above and below cancel.`,
      ),
    ),
  ),

  lesson(
    "fundamental-theorem",
    "The definite integral and the fundamental theorem",
    "Define the definite integral, use its properties, and evaluate it with an antiderivative.",
    read(
      "The definite integral",
      m`The limit of Riemann sums gets its own notation. The **definite integral** of $f$ from $a$ to $b$ is
$$\int_a^b f(x)\,dx = \lim_{n \to \infty}\sum_{k = 1}^{n} f(x_k^*)\,\Delta x,$$
when the limit exists, and it does for every continuous function. $a$ and $b$ are the **limits of integration**. The notation tells its own story: the $\int$ is a stretched S for a sum, $f(x)\,dx$ is a height times a thin width.

It's a **number**, the net signed area, not a family of functions. That's the difference from the indefinite integral of the last two lessons, and the next part of this lesson shows why the two share a name and a symbol.

Some integrals are just geometry: $\int_0^3 2\,dx = 6$ (a rectangle), $\int_0^4 x\,dx = 8$ (a triangle), $\int_{-2}^{2}\sqrt{4 - x^2}\,dx = 2\pi$ (half a disc of radius 2).

**Properties**, all clear from the area picture:
- $\int_a^a f\,dx = 0$ and $\int_b^a f\,dx = -\int_a^b f\,dx$.
- $\int_a^b [cf + g]\,dx = c\int_a^b f\,dx + \int_a^b g\,dx$.
- $\int_a^b f\,dx + \int_b^c f\,dx = \int_a^c f\,dx$.
- If $f \le g$ on $[a, b]$, then $\int_a^b f\,dx \le \int_a^b g\,dx$.`,
    ),
    read(
      "The fundamental theorem of calculus",
      m`Riemann sums are slow. The **fundamental theorem of calculus** replaces them with antiderivatives, connecting the two halves of the subject: areas and slopes are inverse problems.

**Part 1 (evaluating).** If $f$ is continuous on $[a, b]$ and $F$ is any antiderivative of $f$, then
$$\int_a^b f(x)\,dx = F(b) - F(a).$$
We write $F(b) - F(a)$ as $\Big[F(x)\Big]_a^b$. So
$$\int_0^1 x^2\,dx = \left[\frac{x^3}{3}\right]_0^1 = \frac13 - 0 = \frac13,$$
the answer that took a page of sums last lesson. Any antiderivative works, because the $+C$ cancels in the subtraction.

**Part 2 (differentiating an integral).** If $f$ is continuous, the area function
$$A(x) = \int_a^x f(t)\,dt$$
has derivative $A'(x) = f(x)$. In words: **the rate at which area accumulates is the height of the curve.** Push the right edge along by a tiny $h$ and the area grows by a thin strip of height about $f(x)$ and width $h$, so $\frac{A(x + h) - A(x)}{h} \approx f(x)$.

So $\frac{d}{dx}\int_1^x \cos(t^2)\,dt = \cos(x^2)$, even though that integral has no formula. With the chain rule, $\frac{d}{dx}\int_0^{x^3} \sin t\,dt = \sin(x^3)\cdot 3x^2$.`,
    ),
    read(
      "Substitution and net change",
      m`**Substitution in a definite integral.** Change the limits along with the variable, and you never need to go back to $x$:
$$\int_0^2 x(x^2 + 1)^3\,dx \quad\xrightarrow{u = x^2 + 1}\quad \frac12\int_1^5 u^3\,du = \frac12\left[\frac{u^4}{4}\right]_1^5 = \frac{625 - 1}{8} = 78.$$
When $x = 0$, $u = 1$; when $x = 2$, $u = 5$.

**Net change.** Part 1 says something simple about any rate: integrating a rate of change gives the total change.
$$\int_a^b F'(x)\,dx = F(b) - F(a).$$
If $v(t)$ is velocity, $\int_a^b v(t)\,dt$ is the **displacement** (change in position) from $t = a$ to $t = b$. If water flows into a tank at $r(t)$ litres per minute, $\int_0^{10} r(t)\,dt$ is the litres added in 10 minutes.

Displacement and distance differ when the motion reverses: $\int_a^b |v(t)|\,dt$ is the total **distance** travelled. For $v(t) = t - 2$ on $[0, 4]$, the displacement is $\int_0^4 (t - 2)\,dt = 0$ (back where it started), but the distance is 4 (2 m back, then 2 m forward).`,
    ),
    graph(
      "Area by antiderivative",
      m`The shaded area under $y = \cos x$ from 0 to $\frac{\pi}{2}$ is $\sin\frac{\pi}{2} - \sin 0 = 1$, exactly.`,
      {
        fns: [{ expr: "cos(x)", area: { a: 0, b: 1.5708 } }],
        x: [-0.5, 3.5],
        y: [-1.2, 1.5],
      },
    ),
    example(
      "Evaluating a definite integral",
      m`Find $\displaystyle\int_1^4 \left(3\sqrt x - \frac{2}{x^2}\right)dx$.`,
      m`An antiderivative: $3\cdot\frac23x^{3/2} - 2\cdot\frac{x^{-1}}{-1} = 2x^{3/2} + \frac{2}{x}$.`,
      m`At 4: $2\cdot 8 + \frac12 = 16.5$. At 1: $2 + 2 = 4$.`,
      m`The integral is $16.5 - 4 = 12.5$.`,
    ),
    practice(
      num(
        m`$\displaystyle\int_0^2 (3x^2 + 1)\,dx = ?$`,
        10,
        m`$\left[x^3 + x\right]_0^2 = 10$.`,
      ),
      num(
        m`$\displaystyle\int_0^{\pi} \sin x\,dx = ?$`,
        2,
        m`$[-\cos x]_0^{\pi} = 1 - (-1)$.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\displaystyle\int_0^x \sqrt{1 + t^3}\,dt = ?$`,
        "sqrt(1 + x^3)",
        m`Part 2 of the fundamental theorem.`,
        { domain: [0, 3] },
      ),
    ),
    quiz(
      num(m`$\displaystyle\int_1^3 2x\,dx = ?$`, 8, m`$[x^2]_1^3 = 9 - 1$.`),
      num(
        m`$\displaystyle\int_{-1}^{1} x^3\,dx = ?$`,
        0,
        m`An odd function: the two sides cancel.`,
      ),
      num(
        m`$\displaystyle\int_0^1 2x(x^2 + 1)^2\,dx = ?$ (decimal is fine)`,
        7 / 3,
        m`$u = x^2 + 1$ from 1 to 2: $\int_1^2 u^2\,du = \frac{8 - 1}{3}$.`,
      ),
      num(
        m`If $\int_0^5 f\,dx = 7$ and $\int_0^2 f\,dx = 3$, what is $\int_2^5 f\,dx$?`,
        4,
        m`$7 - 3$.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\displaystyle\int_2^{x^2} \cos t\,dt = ?$`,
        "2x*cos(x^2)",
        m`Chain rule with the upper limit $x^2$.`,
      ),
      num(
        m`$v(t) = 3t^2$ m/s. What is the displacement (m) from $t = 0$ to $t = 2$?`,
        8,
        m`$[t^3]_0^2$.`,
      ),
    ),
  ),

  lesson(
    "average-value",
    "Average value of a function",
    "Compute the average value of a function on an interval, and interpret it as a height and as an average rate.",
    read(
      "Averaging infinitely many values",
      m`The average of $n$ numbers is their sum divided by $n$. But what's the average temperature over a day, when the temperature takes a different value at every instant?

Sample $f$ at $n$ evenly spaced points of $[a, b]$ and average them:
$$\frac{f(x_1) + \cdots + f(x_n)}{n} = \frac{1}{b - a}\sum_{k = 1}^{n} f(x_k)\,\frac{b - a}{n} = \frac{1}{b - a}\sum_{k = 1}^{n} f(x_k)\,\Delta x.$$
That's a Riemann sum divided by $b - a$. Let $n \to \infty$ and it becomes the **average value of $f$ on $[a, b]$**:
$$f_{\text{ave}} = \frac{1}{b - a}\int_a^b f(x)\,dx.$$

For $f(x) = x^2$ on $[0, 3]$: $\frac13\int_0^3 x^2\,dx = \frac13\cdot 9 = 3$. Notice that's not the average of the end values (which would be 4.5): the function spends most of its time low and only shoots up near the end.`,
    ),
    read(
      "The average as a height",
      m`Rearranged, the definition says
$$f_{\text{ave}}\cdot(b - a) = \int_a^b f(x)\,dx.$$
**A rectangle of height $f_{\text{ave}}$ on $[a, b]$ has the same area as the region under the curve.** If the curve were made of sand and you levelled it out flat, it would settle at height $f_{\text{ave}}$.

The **mean-value theorem for integrals** says that for a continuous $f$ this level is actually reached: there is a $c$ in $[a, b]$ with
$$f(c) = f_{\text{ave}}.$$
(The function goes from its minimum to its maximum, and the average is between them, so by the intermediate value theorem the function hits it.)

For $x^2$ on $[0, 3]$, $c^2 = 3$ gives $c = \sqrt3 \approx 1.73$: the moment the curve is exactly at its average height.`,
    ),
    read(
      "Average velocity, two ways",
      m`If $v(t)$ is a velocity, its average value is
$$\frac{1}{b - a}\int_a^b v(t)\,dt = \frac{s(b) - s(a)}{b - a},$$
by the fundamental theorem, since $s' = v$. The right side is displacement over time: the familiar **average velocity** from chapter 2. So the two meanings of "average" agree, which is reassuring.

More generally, the average value of a rate $F'$ is the average rate of change of $F$:
$$\frac{1}{b - a}\int_a^b F'(x)\,dx = \frac{F(b) - F(a)}{b - a}.$$
And the mean-value theorem for integrals applied to $F'$ is exactly the mean-value theorem of chapter 3. The pieces of the course fit together.

Some uses: the average power of an electric circuit, the average concentration of a drug in the blood over a dosing period, the average cost per unit over a production run. In each, an integral adds up a changing quantity and dividing by the length of the interval turns the total into a typical value.`,
    ),
    graph(
      "Levelling the sand",
      m`$y = x^2$ on $[0, 3]$ and its average value, the line $y = 3$. The rectangle under the line has the same area as the region under the curve.`,
      {
        fns: [
          { expr: "x^2", area: { a: 0, b: 3 } },
          { expr: "3", color: "#c9502f" },
        ],
        x: [-0.5, 3.5],
        y: [-1, 10],
        points: [{ x: 1.732, y: 3, label: "c = √3" }],
      },
    ),
    example(
      "Average of a sine wave",
      m`Find the average value of $f(x) = \sin x$ on $[0, \pi]$.`,
      m`$\displaystyle\int_0^{\pi}\sin x\,dx = [-\cos x]_0^{\pi} = 2$.`,
      m`Divide by the length $\pi$: $f_{\text{ave}} = \dfrac{2}{\pi} \approx 0.637$.`,
      m`About 64% of the peak height: a fact electrical engineers use for rectified alternating current.`,
    ),
    practice(
      num(
        m`Average value of $f(x) = 2x$ on $[0, 5]$?`,
        5,
        m`$\frac15\int_0^5 2x\,dx = \frac{25}{5}$.`,
      ),
      num(
        m`Average value of $f(x) = x^3$ on $[0, 2]$?`,
        2,
        m`$\frac12\cdot\frac{16}{4}$.`,
      ),
      num(
        m`$f(x) = x^2$ on $[0, 3]$ has average 3. At what $c$ in $[0, 3]$ is $f(c) = 3$? (decimal is fine)`,
        Math.sqrt(3),
        m`$c^2 = 3$.`,
      ),
    ),
    quiz(
      num(
        m`Average value of $f(x) = 4 - x^2$ on $[0, 2]$? (decimal is fine)`,
        8 / 3,
        m`$\frac12\left[4x - \frac{x^3}{3}\right]_0^2 = \frac12\cdot\frac{16}{3}$.`,
      ),
      num(
        m`Average value of $f(x) = \dfrac{1}{x^2}$ on $[1, 2]$?`,
        0.5,
        m`$\int_1^2 x^{-2}\,dx = \left[-\frac1x\right]_1^2 = \frac12$, over length 1.`,
      ),
      num(
        m`A car's position is $s(t) = t^2 + 3t$. What is its average velocity on $[0, 4]$?`,
        7,
        m`$\frac{s(4) - s(0)}{4} = \frac{28}{4}$.`,
      ),
      choose(
        m`A rectangle of height $f_{\text{ave}}$ on $[a, b]$…`,
        [
          m`has the same area as the region under $f$`,
          m`has area $f(b) - f(a)$`,
          m`always lies above the curve`,
        ],
        0,
        m`That's the definition rearranged.`,
      ),
      num(
        m`The temperature is $T(t) = 10 + 6t - t^2$ degrees, $t$ hours after 6 a.m. What is the average over the first 6 hours?`,
        16,
        m`$\frac16\int_0^6 (10 + 6t - t^2)\,dt = \frac16(60 + 108 - 72) = 16$.`,
      ),
    ),
  ),

  chapterTest(
    "integration-test",
    "Chapter 4 test",
    m`This test covers the chapter: antiderivatives and the $+C$, initial-value problems, substitution, sigma notation and Riemann sums, the definite integral and its properties, both parts of the fundamental theorem, net change, and average value.

There are no hints. You need 70% to pass, and you can take it again.`,
    expr(
      m`$\displaystyle\int \left(5x^4 - \frac{3}{x^2}\right)dx = ?$`,
      "x^5 + 3/x",
      m`$x^5 - 3\cdot\frac{x^{-1}}{-1}$.`,
      { upToConstant: true, domain: [0.5, 3] },
    ),
    num(
      m`$y' = \cos x$ and $y(0) = 2$. What is $y\!\left(\tfrac{\pi}{2}\right)$?`,
      3,
      m`$y = \sin x + 2$.`,
    ),
    expr(
      m`$\displaystyle\int x^2(x^3 - 1)^4\,dx = ?$`,
      "(x^3 - 1)^5/15",
      m`$u = x^3 - 1$, $x^2\,dx = \frac13du$.`,
      { upToConstant: true },
    ),
    expr(
      m`$\displaystyle\int \cos(5x)\,dx = ?$`,
      "sin(5x)/5",
      m`$\frac15\sin 5x$.`,
      { upToConstant: true },
    ),
    num(
      m`$\displaystyle\sum_{k = 1}^{6} k^3 = ?$`,
      441,
      m`$\left[\frac{6\cdot 7}{2}\right]^2 = 21^2$.`,
    ),
    num(
      m`Right-endpoint sum for $f(x) = 2x$ on $[0, 3]$ with 3 strips?`,
      12,
      m`Width 1, heights $2, 4, 6$.`,
    ),
    num(
      m`$\displaystyle\int_1^2 (6x^2 - 2x)\,dx = ?$`,
      11,
      m`$[2x^3 - x^2]_1^2 = (16 - 4) - (2 - 1)$.`,
    ),
    num(
      m`$\displaystyle\int_0^{\pi/2} \cos x\,dx = ?$`,
      1,
      m`$[\sin x]_0^{\pi/2}$.`,
    ),
    num(
      m`$\displaystyle\int_0^{4} \frac{1}{\sqrt{2x + 1}}\,dx = ?$`,
      2,
      m`$u = 2x + 1$ from 1 to 9: $\frac12\int_1^9 u^{-1/2}\,du = [\sqrt u]_1^9 = 2$.`,
    ),
    expr(
      m`$\dfrac{d}{dx}\displaystyle\int_1^{x} \frac{1}{1 + t^4}\,dt = ?$`,
      "1/(1 + x^4)",
      m`Part 2 of the fundamental theorem.`,
    ),
    num(
      m`$v(t) = t - 3$ m/s on $[0, 6]$. What is the total distance travelled (m)?`,
      9,
      m`Backwards 4.5 m on $[0, 3]$, forwards 4.5 m on $[3, 6]$.`,
    ),
    num(
      m`Average value of $f(x) = 3x^2$ on $[0, 2]$?`,
      4,
      m`$\frac12\int_0^2 3x^2\,dx = \frac82$.`,
    ),
  ),
);
