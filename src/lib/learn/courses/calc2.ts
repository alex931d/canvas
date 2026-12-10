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

export const CALC2: Course = {
  id: "calc2",
  title: "Calculus II",
  subject: "Calculus",
  blurb:
    "Integration techniques and their uses, differential equations, and infinite series.",
  level:
    "After Calculus I. You'll need derivatives, antiderivatives, the fundamental theorem and u-substitution.",
  icon: "∑",
  cover: "night",
  track: "calc2",
  lessons: [
    lesson(
      "areas-volumes",
      "Areas and volumes",
      "Find the area between curves and the volume of a solid of revolution.",
      read(
        "Area between curves",
        m`The area between $y = f(x)$ on top and $y = g(x)$ underneath, from $a$ to $b$, is
$$A = \int_a^b \big(f(x) - g(x)\big)\,dx.$$
Find where the curves cross to get $a$ and $b$, and check which one is on top.`,
      ),
      read(
        "Volumes of revolution",
        m`Spin a region round the $x$-axis and slice it into thin discs:

- **Discs**: $V = \displaystyle\int_a^b \pi\,[f(x)]^2\,dx$.
- **Washers** (a hole in the middle): $V = \displaystyle\int_a^b \pi\left([R(x)]^2 - [r(x)]^2\right)dx$.
- **Shells** (spinning round the $y$-axis): $V = \displaystyle\int_a^b 2\pi x\, f(x)\,dx$, adding up thin cylinders of radius $x$ and height $f(x)$.`,
      ),
      graph(
        "Between two curves",
        m`$y = x$ is above $y = x^2$ between their crossings at $0$ and $1$.`,
        {
          fns: [{ expr: "x" }, { expr: "x^2" }],
          x: [-0.5, 1.5],
          y: [-0.5, 1.5],
        },
      ),
      example(
        "Area between",
        m`Find the area between $y = x$ and $y = x^2$.`,
        m`They cross where $x = x^2$: $x = 0$ and $x = 1$. On $[0, 1]$, $x \ge x^2$.`,
        m`$A = \displaystyle\int_0^1 (x - x^2)\,dx = \left[\frac{x^2}{2} - \frac{x^3}{3}\right]_0^1 = \frac12 - \frac13 = \frac16$.`,
      ),
      practice(
        num(
          m`Area between $y = 4 - x^2$ and the $x$-axis. (3 decimal places)`,
          32 / 3,
          m`It crosses at $\pm2$: $\displaystyle\int_{-2}^{2}(4 - x^2)\,dx = 16 - \frac{16}{3} = \frac{32}{3} \approx 10.667$.`,
          { tol: 0.002 },
        ),
        num(
          m`Spin $y = \sqrt x$, $0 \le x \le 4$, round the $x$-axis. Volume? (2 decimal places)`,
          8 * Math.PI,
          m`Discs: $\displaystyle\int_0^4 \pi x\,dx = \pi\left[\frac{x^2}{2}\right]_0^4 = 8\pi \approx 25.13$.`,
          { tol: 0.02 },
        ),
        num(
          m`Spin $y = x^2$, $0 \le x \le 1$, round the **$y$-axis** using shells. Volume? (3 decimal places)`,
          Math.PI / 2,
          m`$\displaystyle\int_0^1 2\pi x\cdot x^2\,dx = 2\pi\cdot\frac14 = \frac{\pi}{2} \approx 1.571$.`,
          { tol: 0.002 },
        ),
      ),
    ),
    lesson(
      "by-parts",
      "Integration by parts",
      "Integrate products by choosing u and dv well.",
      read(
        "The product rule backwards",
        m`$$\int u\,dv = uv - \int v\,du$$

Pick $u$ to be the part that gets simpler when you differentiate it. A handy order of preference for $u$ is **LIATE**: Logs, Inverse trig, Algebraic ($x^n$), Trig, Exponential.

Sometimes you need parts twice; sometimes (with $e^x\sin x$) the original integral comes back, and you solve for it.`,
      ),
      example(
        "One round of parts",
        m`Find $\displaystyle\int x e^x\,dx$.`,
        m`$u = x$ (simpler when differentiated), $dv = e^x\,dx$. So $du = dx$, $v = e^x$.`,
        m`$\displaystyle\int x e^x\,dx = xe^x - \int e^x\,dx = xe^x - e^x + C$.`,
      ),
      example(
        "A log on its own",
        m`Find $\displaystyle\int \ln x\,dx$.`,
        m`$u = \ln x$, $dv = dx$: $du = \dfrac1x dx$, $v = x$.`,
        m`$x\ln x - \displaystyle\int x\cdot\frac1x\,dx = x\ln x - x + C$.`,
      ),
      practice(
        expr(
          m`$\displaystyle\int x\cos x\,dx$ (leave out $+C$)`,
          "x sin(x) + cos(x)",
          m`$u = x$, $dv = \cos x\,dx$: $x\sin x - \int\sin x\,dx = x\sin x + \cos x + C$.`,
          { upToConstant: true },
        ),
        expr(
          m`$\displaystyle\int x^2 e^x\,dx$ (leave out $+C$)`,
          "(x^2-2x+2)e^x",
          m`Parts twice: $x^2e^x - 2\int xe^x\,dx = x^2e^x - 2(xe^x - e^x) = (x^2 - 2x + 2)e^x + C$.`,
          { upToConstant: true },
        ),
        num(
          m`$\displaystyle\int_1^e \ln x\,dx$`,
          1,
          m`$[x\ln x - x]_1^e = (e - e) - (0 - 1) = 1$.`,
        ),
      ),
    ),
    lesson(
      "trig-integrals",
      "Trigonometric integrals and substitution",
      "Integrate powers of sine and cosine, and use trig substitution for square roots.",
      read(
        "Powers of sine and cosine",
        m`- An **odd** power: save one factor, turn the rest into the other function with $\sin^2 + \cos^2 = 1$, and substitute. $\int \sin^3 x\,dx$: write $\sin^2 x\sin x = (1 - \cos^2 x)\sin x$, let $u = \cos x$.
- **Even** powers only: use the half-angle forms $\sin^2 x = \tfrac12(1 - \cos 2x)$ and $\cos^2 x = \tfrac12(1 + \cos 2x)$.`,
      ),
      read(
        "Trig substitution",
        m`A square root of a sum or difference of squares turns into a single trig function:

- $\sqrt{a^2 - x^2}$: let $x = a\sin\theta$, so it becomes $a\cos\theta$.
- $\sqrt{a^2 + x^2}$: let $x = a\tan\theta$, so it becomes $a\sec\theta$.
- $\sqrt{x^2 - a^2}$: let $x = a\sec\theta$, so it becomes $a\tan\theta$.

Integrate in $\theta$, then draw a right triangle to turn the answer back into $x$.`,
      ),
      example(
        "Half-angle",
        m`Find $\displaystyle\int \sin^2 x\,dx$.`,
        m`$\sin^2 x = \tfrac12(1 - \cos 2x)$.`,
        m`$\displaystyle\int \tfrac12(1 - \cos 2x)\,dx = \frac x2 - \frac{\sin 2x}{4} + C$.`,
      ),
      practice(
        num(
          m`$\displaystyle\int_0^{\pi}\sin^2 x\,dx$ (3 decimal places)`,
          Math.PI / 2,
          m`$\left[\dfrac x2 - \dfrac{\sin 2x}4\right]_0^\pi = \dfrac\pi2 \approx 1.571$.`,
          { tol: 0.002 },
        ),
        expr(
          m`$\displaystyle\int \sin^3 x\,dx$ (leave out $+C$)`,
          "-cos(x) + cos(x)^3/3",
          m`$\int(1 - u^2)(-du)$ with $u = \cos x$: $-\cos x + \dfrac{\cos^3 x}{3} + C$.`,
          { upToConstant: true },
        ),
        choose(
          m`Which substitution suits $\displaystyle\int\frac{dx}{\sqrt{9 + x^2}}$?`,
          [
            m`$x = 3\sin\theta$`,
            m`$x = 3\tan\theta$`,
            m`$x = 3\sec\theta$`,
            m`$u = 9 + x^2$`,
          ],
          1,
          m`A sum of squares, $a^2 + x^2$ with $a = 3$: $x = 3\tan\theta$ turns $\sqrt{9 + x^2}$ into $3\sec\theta$.`,
        ),
      ),
    ),
    lesson(
      "partial-fractions",
      "Partial fractions",
      "Split rational functions into pieces you can integrate.",
      read(
        "Splitting a fraction",
        m`A rational function whose top has a lower degree than its bottom can be split by the bottom's factors:

- each linear factor $(x - a)$ gives a term $\dfrac{A}{x - a}$;
- a repeated one $(x - a)^2$ gives $\dfrac{A}{x-a} + \dfrac{B}{(x-a)^2}$;
- an irreducible quadratic $x^2 + bx + c$ gives $\dfrac{Ax + B}{x^2 + bx + c}$.

Multiply through by the bottom and match coefficients, or plug in clever values of $x$. (If the top's degree isn't lower, divide first.)`,
      ),
      example(
        "Two linear factors",
        m`Find $\displaystyle\int\frac{5x - 1}{(x - 1)(x + 2)}\,dx$.`,
        m`$\dfrac{5x - 1}{(x-1)(x+2)} = \dfrac{A}{x - 1} + \dfrac{B}{x + 2}$, so $5x - 1 = A(x + 2) + B(x - 1)$.`,
        m`$x = 1$: $4 = 3A$, $A = \tfrac43$. $x = -2$: $-11 = -3B$, $B = \tfrac{11}{3}$.`,
        m`$\displaystyle\int = \frac43\ln|x - 1| + \frac{11}{3}\ln|x + 2| + C$.`,
      ),
      practice(
        num(
          m`$\dfrac{1}{x(x+1)} = \dfrac{A}{x} + \dfrac{B}{x+1}$. What is $B$?`,
          -1,
          m`$1 = A(x+1) + Bx$. $x = 0$: $A = 1$. $x = -1$: $B = -1$.`,
        ),
        num(
          m`$\displaystyle\int_1^2 \frac{dx}{x(x+1)}$ (4 decimal places)`,
          Math.log(4 / 3),
          m`$\left[\ln x - \ln(x+1)\right]_1^2 = \ln\tfrac23 - \ln\tfrac12 = \ln\tfrac43 \approx 0.2877$.`,
          { tol: 0.0005 },
        ),
        expr(
          m`$\displaystyle\int \frac{2}{x^2 - 1}\,dx$ for $x > 1$ (leave out $+C$)`,
          "ln(x-1) - ln(x+1)",
          m`$\dfrac{2}{(x-1)(x+1)} = \dfrac{1}{x-1} - \dfrac{1}{x+1}$, so $\ln(x - 1) - \ln(x + 1) + C$.`,
          { upToConstant: true, domain: [1.2, 5] },
        ),
      ),
    ),
    lesson(
      "improper",
      "Improper integrals",
      "Decide whether integrals over infinite ranges, or of infinite functions, converge.",
      read(
        "Integrals that go on forever",
        m`An integral is **improper** if a limit is infinite or the function blows up inside the interval. Define it as a limit:
$$\int_1^\infty f(x)\,dx = \lim_{b\to\infty}\int_1^b f(x)\,dx.$$
If the limit is a finite number it **converges**; otherwise it **diverges**.

The key family: $\displaystyle\int_1^\infty \frac{dx}{x^p}$ converges exactly when $p > 1$. So $\int_1^\infty \frac{dx}{x^2} = 1$, but $\int_1^\infty \frac{dx}{x}$ diverges (it grows like $\ln b$).

**Comparison**: if $0 \le f \le g$ and $\int g$ converges, so does $\int f$; if $\int f$ diverges, so does $\int g$.`,
      ),
      graph(
        "Finite area, infinite length",
        m`$\dfrac{1}{x^2}$ (teal) has area 1 beyond $x = 1$; $\dfrac1x$ (red) has infinite area, though both head to 0.`,
        {
          fns: [{ expr: "1/x^2" }, { expr: "1/x" }],
          x: [0, 10],
          y: [0, 2],
        },
      ),
      practice(
        num(
          m`$\displaystyle\int_1^\infty \frac{dx}{x^3}$`,
          0.5,
          m`$\lim_{b\to\infty}\left[-\dfrac{1}{2x^2}\right]_1^b = 0 + \dfrac12$.`,
        ),
        num(
          m`$\displaystyle\int_0^\infty e^{-2x}\,dx$`,
          0.5,
          m`$\left[-\tfrac12 e^{-2x}\right]_0^\infty = 0 + \tfrac12$.`,
        ),
        choose(
          m`Does $\displaystyle\int_0^1 \frac{dx}{\sqrt x}$ converge?`,
          ["Yes, to 2", "Yes, to 1", "No, it diverges", "Yes, to ½"],
          0,
          m`$\lim_{a\to 0^+}\left[2\sqrt x\right]_a^1 = 2$. Near 0, $x^{-1/2}$ blows up slowly enough.`,
        ),
      ),
    ),
    lesson(
      "applications",
      "Arc length, surface area and other applications",
      "Use integrals for lengths of curves, surfaces, work and centres of mass.",
      read(
        "Adding up little pieces",
        m`The same idea every time: cut the thing into tiny pieces, write the amount for one piece, and integrate.

- **Arc length** of $y = f(x)$: $L = \displaystyle\int_a^b\sqrt{1 + [f'(x)]^2}\,dx$ (Pythagoras on a tiny piece).
- **Surface area** spinning round the $x$-axis: $S = \displaystyle\int_a^b 2\pi f(x)\sqrt{1 + [f'(x)]^2}\,dx$.
- **Work** by a varying force: $W = \displaystyle\int_a^b F(x)\,dx$. A spring with constant $k$ stretched from 0 to $d$ takes $\tfrac12 kd^2$.
- **Centre of mass** of a region: $\bar x = \dfrac{1}{A}\displaystyle\int_a^b x f(x)\,dx$.`,
      ),
      lab(
        "Work stored in a spring",
        m`Stretching a spring by $x$ takes a force $kx$, so pulling it out to $A$ stores $\int_0^A kx\,dx = \tfrac12 kA^2$ of energy. Watch the **spring energy** graph: it peaks at $\tfrac12 kA^2$ every time the block is furthest out.`,
        {
          sim: "spring",
          params: { mass: 1, k: 20, amplitude: 0.4, damping: 0 },
          graph: "pe",
        },
        m`With $k = 20$ and $A = 0.4$, $\tfrac12 kA^2 = 1.6$ J. Does the graph agree?`,
      ),
      practice(
        num(
          m`Arc length of $y = \tfrac23 x^{3/2}$ from $x = 0$ to $3$. (3 decimal places)`,
          (2 / 3) * (8 - 1),
          m`$f' = \sqrt x$, so $L = \displaystyle\int_0^3\sqrt{1 + x}\,dx = \left[\tfrac23(1+x)^{3/2}\right]_0^3 = \tfrac23(8 - 1) = \tfrac{14}{3} \approx 4.667$.`,
          { tol: 0.002 },
        ),
        num(
          m`How much work stretches a spring with $k = 50$ N/m by 0.2 m? (J)`,
          1,
          m`$\tfrac12(50)(0.2)^2 = 1$ J.`,
          { unit: "J" },
        ),
        num(
          m`A force $F(x) = 3x^2$ newtons moves an object from $x = 0$ to $x = 2$ m. Work done? (J)`,
          8,
          m`$\displaystyle\int_0^2 3x^2\,dx = [x^3]_0^2 = 8$ J.`,
          { unit: "J" },
        ),
      ),
    ),
    lesson(
      "differential-equations",
      "Differential equations",
      "Solve separable equations, read slope fields, and model growth, decay and oscillation.",
      read(
        "Equations about rates",
        m`A **differential equation** relates a function to its derivatives. $\dfrac{dy}{dt} = ky$ says "grows in proportion to its size", and its solution is $y = y_0e^{kt}$: exponential growth ($k > 0$) or decay ($k < 0$).

**Separable** equations $\dfrac{dy}{dx} = g(x)h(y)$: get the $y$'s on one side and integrate both:
$$\int\frac{dy}{h(y)} = \int g(x)\,dx.$$

**Euler's method** steps along numerically: $y_{n+1} = y_n + h\,f(x_n, y_n)$.`,
      ),
      lab(
        "An equation you can watch",
        m`A mass on a spring obeys $m\,x'' = -kx$: the spring pulls back in proportion to how far it's stretched. Its solution is $x(t) = A\cos(\omega t)$ with $\omega = \sqrt{k/m}$. Add damping and the equation becomes $m\,x'' = -kx - bx'$: the oscillation dies away exponentially.`,
        {
          sim: "spring",
          params: { mass: 1, k: 25, amplitude: 0.5, damping: 0.6 },
          graph: "x",
        },
        m`Set damping to 0. Then try a big damping like 4: the block creeps back without swinging (overdamped).`,
      ),
      example(
        "Separate and solve",
        m`Solve $\dfrac{dy}{dx} = xy$ with $y(0) = 2$.`,
        m`Separate: $\dfrac{dy}{y} = x\,dx$.`,
        m`Integrate: $\ln|y| = \dfrac{x^2}{2} + C$, so $y = Ae^{x^2/2}$.`,
        m`$y(0) = A = 2$: $y = 2e^{x^2/2}$.`,
      ),
      practice(
        num(
          m`A sample decays by $\dfrac{dm}{dt} = -0.1m$, starting at 50 g. How much is left after 10 years? (g, 2 decimal places)`,
          50 * Math.exp(-1),
          m`$m = 50e^{-0.1t}$; $m(10) = 50e^{-1} \approx 18.39$ g.`,
          { tol: 0.01, unit: "g" },
        ),
        num(
          m`One step of Euler's method for $y' = x + y$, $y(0) = 1$, step $h = 0.1$: what is $y(0.1)$?`,
          1.1,
          m`$y_1 = 1 + 0.1(0 + 1) = 1.1$.`,
        ),
        expr(
          m`Solve $\dfrac{dy}{dx} = \dfrac{x}{y}$ with $y(0) = 3$, $y > 0$. Write $y = \ldots$`,
          "sqrt(x^2+9)",
          m`$y\,dy = x\,dx$, so $\dfrac{y^2}{2} = \dfrac{x^2}{2} + C$; $y(0) = 3$ gives $y^2 = x^2 + 9$.`,
        ),
      ),
    ),
    lesson(
      "sequences",
      "Sequences",
      "Find the limit of a sequence, and use the monotone convergence theorem.",
      read(
        "Lists that go on",
        m`A **sequence** $a_1, a_2, a_3, \ldots$ **converges** to $L$ if $a_n$ gets as close to $L$ as you like for large $n$: $\lim_{n\to\infty} a_n = L$. Otherwise it diverges.

Tools: the same limit laws as for functions; L'Hôpital (treat $n$ as a real $x$); and the squeeze theorem.

Useful facts: $r^n \to 0$ if $|r| < 1$; $\dfrac{n^p}{e^n} \to 0$; $\left(1 + \tfrac{x}{n}\right)^n \to e^x$.

**Monotone convergence**: a sequence that only increases and stays below some bound must converge (and likewise decreasing and bounded below).`,
      ),
      practice(
        num(
          m`$\lim_{n\to\infty}\dfrac{3n^2 + 1}{n^2 - 5n}$`,
          3,
          m`Divide by $n^2$: $\dfrac{3 + 1/n^2}{1 - 5/n} \to 3$.`,
        ),
        num(
          m`$\lim_{n\to\infty}\left(1 + \dfrac{2}{n}\right)^n$ (3 decimal places)`,
          Math.exp(2),
          m`$\left(1 + \tfrac xn\right)^n \to e^x$, so $e^2 \approx 7.389$.`,
          { tol: 0.002 },
        ),
        choose(
          m`Does $a_n = (-1)^n$ converge?`,
          [
            "Yes, to 0",
            "Yes, to 1",
            "No: it keeps jumping between −1 and 1",
            "Yes, to −1",
          ],
          2,
          m`It never settles down, so it diverges.`,
        ),
        num(
          m`$\lim_{n\to\infty}\dfrac{\sin n}{n}$`,
          0,
          m`$-\tfrac1n \le \tfrac{\sin n}{n} \le \tfrac1n$, and both sides go to 0: squeeze.`,
        ),
      ),
    ),
    lesson(
      "series-tests",
      "Series and convergence tests",
      "Decide whether a series converges with the right test.",
      read(
        "Adding forever",
        m`A **series** $\sum a_n$ converges if its partial sums $S_N = a_1 + \cdots + a_N$ converge.

- **Geometric**: $\sum_{n=0}^\infty ar^n = \dfrac{a}{1 - r}$ if $|r| < 1$; diverges otherwise.
- **Divergence test**: if $a_n \not\to 0$, the series diverges. (If $a_n \to 0$, it tells you nothing.)
- **$p$-series**: $\sum \dfrac1{n^p}$ converges iff $p > 1$. The harmonic series $\sum\frac1n$ diverges.
- **Comparison**, **limit comparison**: compare with a series you know.
- **Ratio test**: $L = \lim\left|\dfrac{a_{n+1}}{a_n}\right|$. $L < 1$ converges, $L > 1$ diverges, $L = 1$: no verdict. Great for factorials and powers.
- **Alternating series**: $\sum(-1)^n b_n$ converges if $b_n$ decreases to 0.`,
      ),
      example(
        "Ratio test",
        m`Does $\displaystyle\sum_{n=1}^\infty \frac{2^n}{n!}$ converge?`,
        m`$\left|\dfrac{a_{n+1}}{a_n}\right| = \dfrac{2^{n+1}}{(n+1)!}\cdot\dfrac{n!}{2^n} = \dfrac{2}{n+1} \to 0$.`,
        m`$0 < 1$, so it converges (to $e^2 - 1$, in fact).`,
      ),
      practice(
        num(
          m`$\displaystyle\sum_{n=0}^\infty \left(\frac13\right)^n$`,
          1.5,
          m`Geometric with $a = 1$, $r = \tfrac13$: $\dfrac{1}{1 - 1/3} = \dfrac32$.`,
        ),
        choose(
          m`$\displaystyle\sum \frac{n}{n + 1}$:`,
          [
            "Converges by the ratio test",
            "Diverges: the terms go to 1, not 0",
            "Converges: it's a p-series",
            "Converges to 1",
          ],
          1,
          m`$\tfrac{n}{n+1} \to 1 \ne 0$, so by the divergence test it diverges.`,
        ),
        choose(
          m`$\displaystyle\sum \frac{(-1)^n}{n}$:`,
          [
            "Diverges like the harmonic series",
            "Converges by the alternating series test",
            "Converges by the ratio test",
            "Diverges by the divergence test",
          ],
          1,
          m`$\tfrac1n$ decreases to 0, so the alternating series converges (to $-\ln 2$), even though $\sum \tfrac1n$ diverges.`,
        ),
        num(
          m`$\displaystyle\sum_{n=1}^\infty \frac{3}{4^n}$`,
          1,
          m`Geometric, first term $\tfrac34$, ratio $\tfrac14$: $\dfrac{3/4}{1 - 1/4} = 1$.`,
        ),
      ),
    ),
    lesson(
      "power-series",
      "Power series",
      "Find the radius and interval of convergence, and differentiate and integrate power series.",
      read(
        "Polynomials that never stop",
        m`A **power series** is $\sum_{n=0}^\infty c_n(x - a)^n$. It converges for $x$ within some **radius** $R$ of $a$ and diverges beyond it; the endpoints $a \pm R$ need checking separately.

Find $R$ with the ratio test: $\lim\left|\dfrac{c_{n+1}(x-a)^{n+1}}{c_n(x-a)^n}\right| < 1$.

Inside the radius you can differentiate and integrate term by term. From the geometric series,
$$\frac{1}{1 - x} = \sum_{n=0}^\infty x^n \quad (|x| < 1),$$
and integrating gives $-\ln(1 - x) = \sum \dfrac{x^{n+1}}{n+1}$.`,
      ),
      graph(
        "A geometric series as a function",
        m`$\dfrac{1}{1-x}$ (teal) against its first few terms $1 + x + x^2 + x^3 + x^4$ (red): close inside $(-1, 1)$, hopeless outside.`,
        {
          fns: [{ expr: "1/(1-x)" }, { expr: "1 + x + x^2 + x^3 + x^4" }],
          x: [-2, 1.5],
          y: [-2, 8],
        },
      ),
      practice(
        num(
          m`Radius of convergence of $\displaystyle\sum \frac{x^n}{3^n}$?`,
          3,
          m`Ratio: $\dfrac{|x|}{3} < 1$, so $|x| < 3$.`,
        ),
        choose(
          m`Radius of convergence of $\displaystyle\sum \frac{x^n}{n!}$?`,
          ["0", "1", m`$e$`, m`Infinite: it converges for every $x$`],
          3,
          m`Ratio: $\dfrac{|x|}{n+1} \to 0 < 1$ for every $x$, so $R = \infty$. It's the series for $e^x$.`,
        ),
        expr(
          m`Write the sum $\displaystyle\sum_{n=0}^\infty (2x)^n$ as a function (for $|x| < \tfrac12$).`,
          "1/(1-2x)",
          m`Geometric with ratio $2x$: $\dfrac{1}{1 - 2x}$.`,
          { domain: [-0.4, 0.4] },
        ),
      ),
    ),
    lesson(
      "taylor",
      "Taylor and Maclaurin series",
      "Build Taylor series, use the standard ones, and estimate the error.",
      read(
        "Matching every derivative",
        m`The **Taylor series** of $f$ about $a$ matches every derivative at $a$:
$$f(x) = \sum_{n=0}^\infty \frac{f^{(n)}(a)}{n!}(x - a)^n.$$
About $a = 0$ it's called a **Maclaurin** series. The ones to know:
$$e^x = \sum\frac{x^n}{n!},\quad \sin x = x - \frac{x^3}{3!} + \frac{x^5}{5!} - \cdots,\quad \cos x = 1 - \frac{x^2}{2!} + \frac{x^4}{4!} - \cdots$$

Stopping after the $x^n$ term gives the **Taylor polynomial** $T_n$. The error is at most $\dfrac{M}{(n+1)!}|x - a|^{n+1}$, where $M$ bounds $|f^{(n+1)}|$ (Taylor's inequality).`,
      ),
      graph(
        "Polynomials hugging a curve",
        m`$\sin x$ (teal), $T_3 = x - \tfrac{x^3}{6}$ (red) and $T_5$ (blue). More terms hug it for longer.`,
        {
          fns: [
            { expr: "sin(x)" },
            { expr: "x - x^3/6" },
            { expr: "x - x^3/6 + x^5/120" },
          ],
          x: [-6, 6],
          y: [-3, 3],
        },
      ),
      example(
        "Estimate with a series",
        m`Use $T_4$ for $\cos x$ to estimate $\cos 0.5$.`,
        m`$\cos x \approx 1 - \dfrac{x^2}{2} + \dfrac{x^4}{24}$.`,
        m`$1 - 0.125 + 0.0026042 = 0.8776042$. (The true value is $0.8775826\ldots$)`,
      ),
      practice(
        num(
          m`The coefficient of $x^3$ in the Maclaurin series of $e^x$? (3 decimal places)`,
          1 / 6,
          m`$\dfrac{1}{3!} = \dfrac16 \approx 0.167$.`,
          { tol: 0.001 },
        ),
        expr(
          m`The Maclaurin polynomial $T_2$ for $e^{2x}$.`,
          "1 + 2x + 2x^2",
          m`Replace $x$ by $2x$ in $1 + x + \tfrac{x^2}{2}$: $1 + 2x + 2x^2$.`,
        ),
        num(
          m`Estimate $e^{0.1}$ with $T_2$ of $e^x$. (4 decimal places)`,
          1.105,
          m`$1 + 0.1 + 0.005 = 1.105$ (true: $1.10517$).`,
          { tol: 0.0005 },
        ),
        written(
          m`Why does $\sin x \approx x$ for small $x$?`,
          m`The Maclaurin series of sin x starts x - x^3/6 + ..., and for small x the cubic and higher terms are tiny, so sin x ≈ x.`,
          m`$\sin x = x - \tfrac{x^3}{6} + \cdots$. When $x$ is small, $x^3$ is far smaller than $x$ (at $x = 0.1$, $\tfrac{x^3}{6} \approx 0.00017$), so only the first term matters.`,
        ),
      ),
    ),
    lesson(
      "parametric-polar",
      "Parametric and polar curves",
      "Find slopes, areas and lengths of curves given by parameters or in polar coordinates.",
      read(
        "Parametric curves",
        m`A curve can be traced by $x = f(t)$, $y = g(t)$, like a point moving in time. Then
$$\frac{dy}{dx} = \frac{dy/dt}{dx/dt}, \qquad L = \int_a^b\sqrt{\left(\frac{dx}{dt}\right)^2 + \left(\frac{dy}{dt}\right)^2}\,dt.$$
A projectile is a parametric curve: $x = v\cos\theta\,t$, $y = v\sin\theta\,t - \tfrac12gt^2$.`,
      ),
      read(
        "Polar curves",
        m`In polar coordinates a point is $(r, \theta)$, with $x = r\cos\theta$ and $y = r\sin\theta$. A curve $r = f(\theta)$ sweeps out area
$$A = \int_\alpha^\beta \frac12 r^2\,d\theta$$
(thin pie slices of area $\tfrac12 r^2\,d\theta$). The cardioid $r = 1 + \cos\theta$ has area $\tfrac{3\pi}{2}$.`,
      ),
      lab(
        "A parametric curve in flight",
        m`The ball's path is the parametric curve $x(t) = v\cos\theta\,t$, $y(t) = v\sin\theta\,t - \tfrac12gt^2$. Turn on velocity arrows: the arrow's direction is $\left(\tfrac{dx}{dt}, \tfrac{dy}{dt}\right)$, tangent to the path, and its slope is $\tfrac{dy}{dx}$.`,
        {
          sim: "projectile",
          params: { speed: 16, angle: 60, height: 0, g: 9.81, drag: 0 },
          graph: "vy",
        },
      ),
      practice(
        num(
          m`For $x = t^2$, $y = t^3$, what is $\dfrac{dy}{dx}$ at $t = 2$?`,
          3,
          m`$\dfrac{3t^2}{2t} = \dfrac{3t}{2} = 3$ at $t = 2$.`,
        ),
        num(
          m`Length of $x = \cos t$, $y = \sin t$ for $0 \le t \le \pi$. (3 decimal places)`,
          Math.PI,
          m`$\sqrt{\sin^2 t + \cos^2 t} = 1$, so $L = \pi \approx 3.142$: half a unit circle.`,
          { tol: 0.002 },
        ),
        num(
          m`Area inside $r = 2$ (all $\theta$). (3 decimal places)`,
          4 * Math.PI,
          m`$\displaystyle\int_0^{2\pi}\tfrac12(4)\,d\theta = 4\pi \approx 12.566$.`,
          { tol: 0.002 },
        ),
      ),
    ),
  ],
};
