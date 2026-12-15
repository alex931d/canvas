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

/** Chapter 5: exponential, logarithmic and inverse trigonometric functions. */
export const CH5 = chapter(
  "transcendental",
  "Exponential, logarithmic and inverse trigonometric functions",
  "Derivatives and integrals of logarithms and exponentials, L'Hôpital's rule for indeterminate limits, and the derivatives of the inverse trigonometric functions.",

  lesson(
    "logarithm-derivatives",
    "Derivatives and integrals with logarithms",
    "Differentiate ln x and logarithms of functions, integrate 1/x, and use logarithmic differentiation.",
    read(
      "The derivative of ln x",
      m`The natural logarithm $\ln x$ is the inverse of $e^x$, defined for $x > 0$. Its derivative is one of the most useful results in calculus:
$$\frac{d}{dx}\ln x = \frac1x \qquad (x > 0).$$

One way to see it: $y = \ln x$ means $e^y = x$. Differentiate implicitly (and take on trust for one more lesson that $e^y$ is its own derivative): $e^y\frac{dy}{dx} = 1$, so $\frac{dy}{dx} = \frac{1}{e^y} = \frac1x$.

It fits the graph: $\ln x$ climbs steeply near 0 (slope $\frac1x$ is huge), passes through $(1, 0)$ with slope 1, and keeps rising for ever, but more and more slowly.

With the chain rule:
$$\frac{d}{dx}\ln(g(x)) = \frac{g'(x)}{g(x)}.$$
So $\frac{d}{dx}\ln(x^2 + 1) = \frac{2x}{x^2 + 1}$ and $\frac{d}{dx}\ln(\cos x) = \frac{-\sin x}{\cos x} = -\tan x$.

Logarithm laws often make a derivative easier: $\ln\left(x^3\sqrt{x + 1}\right) = 3\ln x + \frac12\ln(x + 1)$, whose derivative is simply $\frac3x + \frac{1}{2(x + 1)}$. Simplify with the laws first, differentiate second.`,
    ),
    read(
      "ln |x| and the integral of 1/x",
      m`$\ln x$ only takes positive inputs, but $\frac1x$ exists for negative $x$ too. The function $\ln|x|$ covers both sides, and for $x < 0$, $\frac{d}{dx}\ln(-x) = \frac{-1}{-x} = \frac1x$ as well. So
$$\frac{d}{dx}\ln|x| = \frac1x \qquad (x \ne 0).$$

That fills the gap in the power rule for integrals, which failed at $n = -1$:
$$\int \frac1x\,dx = \ln|x| + C.$$
And with substitution, whenever the top is the derivative of the bottom,
$$\int \frac{g'(x)}{g(x)}\,dx = \ln|g(x)| + C.$$
For example $\int \frac{2x}{x^2 + 4}\,dx = \ln(x^2 + 4) + C$ (no absolute value needed: $x^2 + 4 > 0$), and
$$\int \tan x\,dx = \int \frac{\sin x}{\cos x}\,dx = -\ln|\cos x| + C.$$

The integral also explains a number from chapter 4: $\int_1^3 \frac1x\,dx = \ln 3 - \ln 1 = \ln 3$. In fact some books **define** $\ln x$ as $\int_1^x \frac1t\,dt$, the area under the hyperbola from 1 to $x$, and build the whole theory from there.

**Other bases.** Since $\log_b x = \frac{\ln x}{\ln b}$, its derivative is $\frac{1}{x\ln b}$.`,
    ),
    read(
      "Logarithmic differentiation",
      m`Logarithms turn products into sums, quotients into differences and powers into multiples. That makes them a tool for differentiating messy products and quotients, and functions like $x^x$ that no rule so far can handle.

**The method:** take $\ln$ of both sides, simplify with the log laws, differentiate implicitly, then multiply through by $y$.

Example: $y = x^x$ for $x > 0$. Neither the power rule (the exponent isn't constant) nor an exponential rule (the base isn't constant) applies.
$$\ln y = x\ln x \quad\Longrightarrow\quad \frac{y'}{y} = \ln x + x\cdot\frac1x = \ln x + 1,$$
so $y' = x^x(\ln x + 1)$.

Example: $y = \dfrac{x^2\sqrt{x + 3}}{(x - 1)^4}$. Then $\ln y = 2\ln x + \frac12\ln(x + 3) - 4\ln(x - 1)$, and
$$y' = y\left(\frac2x + \frac{1}{2(x + 3)} - \frac{4}{x - 1}\right),$$
far tidier than two product rules and a quotient rule.`,
    ),
    graph(
      "ln x and its slope",
      m`$y = \ln x$ and its derivative, drawn by the graph: exactly the hyperbola $\frac1x$.`,
      {
        fns: [{ expr: "ln(x)", derivative: true }],
        x: [0, 6],
        y: [-3, 4],
      },
    ),
    example(
      "A log-law shortcut",
      m`Differentiate $y = \ln\dfrac{x^2}{\sqrt{x^2 + 1}}$.`,
      m`Simplify first: $y = 2\ln x - \tfrac12\ln(x^2 + 1)$ (for $x > 0$).`,
      m`Differentiate: $y' = \dfrac2x - \dfrac12\cdot\dfrac{2x}{x^2 + 1} = \dfrac2x - \dfrac{x}{x^2 + 1}$.`,
      m`Over a common denominator, $y' = \dfrac{x^2 + 2}{x(x^2 + 1)}$.`,
    ),
    practice(
      expr(
        m`$\dfrac{d}{dx}\ln(5x) = ?$`,
        "1/x",
        m`$\ln 5 + \ln x$: the constant drops out.`,
        { domain: [0.5, 3] },
      ),
      expr(
        m`$\displaystyle\int \frac{3}{x}\,dx = ?$ (for $x > 0$)`,
        "3ln(x)",
        m`$3\ln|x| + C$.`,
        { upToConstant: true, domain: [0.5, 3] },
      ),
      expr(
        m`$\dfrac{d}{dx}\left(x\ln x\right) = ?$`,
        "ln(x) + 1",
        m`Product rule: $\ln x + x\cdot\frac1x$.`,
        { domain: [0.5, 3] },
      ),
    ),
    quiz(
      expr(
        m`$\dfrac{d}{dx}\ln\!\left(x^2 + 3\right) = ?$`,
        "2x/(x^2 + 3)",
        m`$\frac{g'}{g}$.`,
      ),
      expr(
        m`$\displaystyle\int \frac{2x + 1}{x^2 + x + 1}\,dx = ?$`,
        "ln(x^2 + x + 1)",
        m`The top is the derivative of the bottom.`,
        { upToConstant: true },
      ),
      num(
        m`$\displaystyle\int_1^{e} \frac{1}{x}\,dx = ?$`,
        1,
        m`$\ln e - \ln 1$.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\ln(\sin x) = ?$ (where $\sin x > 0$)`,
        "cos(x)/sin(x)",
        m`$\frac{\cos x}{\sin x} = \cot x$.`,
        { domain: [0.3, 2.8] },
      ),
      num(
        m`$y = x^x$. What is $y'(1)$?`,
        1,
        m`$y' = x^x(\ln x + 1)$: $1\cdot(0 + 1)$.`,
      ),
    ),
  ),

  lesson(
    "exponential-derivatives",
    "Derivatives and integrals with exponentials",
    "Differentiate and integrate e^x and other exponentials, find derivatives of inverse functions, and model growth.",
    read(
      "e^x is its own derivative",
      m`The number $e \approx 2.71828$ is chosen so that the exponential $e^x$ has slope exactly 1 where it crosses the $y$-axis. From that one fact, the definition of the derivative gives
$$\frac{d}{dx}e^x = \lim_{h \to 0}\frac{e^{x + h} - e^x}{h} = e^x\lim_{h \to 0}\frac{e^h - 1}{h} = e^x\cdot 1 = e^x.$$
**$e^x$ is its own derivative**: at every point its slope equals its height. It's the only function (apart from multiples $Ce^x$) with that property, and that's why it appears wherever a quantity grows or shrinks in proportion to its size.

With the chain rule:
$$\frac{d}{dx}e^{g(x)} = e^{g(x)}g'(x).$$
So $\frac{d}{dx}e^{3x} = 3e^{3x}$, $\frac{d}{dx}e^{-x^2} = -2xe^{-x^2}$, and $\frac{d}{dx}e^{\sin x} = \cos x\,e^{\sin x}$.

**Other bases.** $b^x = e^{x\ln b}$, so
$$\frac{d}{dx}b^x = b^x\ln b.$$
For $2^x$ the factor is $\ln 2 \approx 0.693$; for $10^x$ it's $\ln 10 \approx 2.303$. Only for base $e$ is the factor exactly 1, which is why calculus prefers $e$.`,
    ),
    read(
      "Integrals of exponentials",
      m`Reversing the derivative:
$$\int e^x\,dx = e^x + C, \qquad \int e^{ax}\,dx = \frac1ae^{ax} + C, \qquad \int b^x\,dx = \frac{b^x}{\ln b} + C.$$
And by substitution, $\int g'(x)e^{g(x)}\,dx = e^{g(x)} + C$: for example
$$\int xe^{x^2}\,dx = \frac12e^{x^2} + C \qquad (u = x^2).$$

**Growth and decay.** If a quantity changes at a rate proportional to its size,
$$\frac{dy}{dt} = ky,$$
then $y = y_0e^{kt}$, where $y_0$ is the starting amount. Check: $\frac{d}{dt}y_0e^{kt} = ky_0e^{kt} = ky$. With $k > 0$ it's exponential growth (bacteria, compound interest); with $k < 0$ exponential decay (radioactive material, a drug leaving the body, a cooling cup of coffee's excess temperature).

The doubling time (or half-life) is constant: $y$ doubles when $e^{kt} = 2$, at $t = \frac{\ln 2}{k}$, whatever the starting amount.`,
    ),
    read(
      "Derivatives of inverse functions",
      m`$\ln x$ and $e^x$ are inverses, and their derivatives are linked by a general rule. If $f$ and $f^{-1}$ are inverse functions, then $f(f^{-1}(x)) = x$; differentiating with the chain rule gives $f'(f^{-1}(x))\cdot(f^{-1})'(x) = 1$, so
$$(f^{-1})'(x) = \frac{1}{f'(f^{-1}(x))}.$$
**The slope of the inverse is the reciprocal of the slope of the original, at the matching point.** That's what you'd expect from the graphs: reflecting in $y = x$ swaps rise and run.

Example: $f(x) = x^3 + x$ is increasing, so it has an inverse, but you can't solve for it with algebra. Still, $f(1) = 2$, so $f^{-1}(2) = 1$, and
$$(f^{-1})'(2) = \frac{1}{f'(1)} = \frac{1}{3 + 1} = \frac14.$$

Applied to $e^x$ and $\ln x$: $(\ln)'(x) = \frac{1}{e^{\ln x}} = \frac1x$, the same answer as last lesson. The next-but-one lesson uses the same rule on the inverse trig functions.`,
    ),
    graph(
      "Slope equals height",
      m`$y = e^{kx}$ and its derivative $ke^{kx}$. When $k = 1$ the two curves are one and the same.`,
      {
        fns: [{ expr: "e^(k*x)", derivative: true }],
        params: [{ name: "k", value: 1, min: -1.5, max: 2 }],
        x: [-3, 3],
        y: [-1, 8],
      },
    ),
    example(
      "A half-life",
      m`A drug is cleared from the blood at a rate proportional to the amount present, with $k = -0.2$ per hour. A 50 mg dose is given. How much remains after 5 hours, and what is the half-life?`,
      m`$y(t) = 50e^{-0.2t}$, so $y(5) = 50e^{-1} \approx 18.4$ mg.`,
      m`Half-life: $e^{-0.2t} = \frac12$, so $t = \dfrac{\ln 2}{0.2} \approx 3.47$ hours.`,
    ),
    practice(
      expr(m`$\dfrac{d}{dx}e^{5x} = ?$`, "5e^(5x)", m`Chain rule.`),
      expr(
        m`$\dfrac{d}{dx}\left(x^2e^x\right) = ?$`,
        "(x^2 + 2x)*e^x",
        m`$2xe^x + x^2e^x$.`,
      ),
      expr(
        m`$\displaystyle\int e^{-3x}\,dx = ?$`,
        "-e^(-3x)/3",
        m`$\frac{1}{-3}e^{-3x}$.`,
        { upToConstant: true },
      ),
    ),
    quiz(
      expr(m`$\dfrac{d}{dx}e^{x^2} = ?$`, "2x*e^(x^2)", m`$e^{x^2}\cdot 2x$.`),
      expr(m`$\dfrac{d}{dx}3^x = ?$`, "3^x*ln(3)", m`$b^x\ln b$.`),
      num(
        m`$\displaystyle\int_0^{1} e^x\,dx = ?$ (decimal is fine)`,
        Math.E - 1,
        m`$e - 1 \approx 1.718$.`,
      ),
      num(
        m`$f(x) = x^3 + 2x$ has $f(1) = 3$. What is $(f^{-1})'(3)$?`,
        0.2,
        m`$\frac{1}{f'(1)} = \frac{1}{3 + 2}$.`,
      ),
      num(
        m`Bacteria double every 3 hours. Starting from 100, how many after 12 hours?`,
        1600,
        m`Four doublings: $100\cdot 2^4$.`,
      ),
    ),
  ),

  lesson(
    "lhopital",
    "L'Hôpital's rule and indeterminate forms",
    "Evaluate 0/0 and ∞/∞ limits with derivatives, and turn other indeterminate forms into ones the rule can handle.",
    read(
      "The rule",
      m`Chapter 1 handled $\frac00$ limits by factoring and cancelling. That fails for limits like $\lim_{x \to 0}\frac{e^x - 1}{x}$ or $\lim_{x \to \infty}\frac{\ln x}{x}$, which mix different kinds of function. **L'Hôpital's rule** handles them with derivatives:

If $\lim \frac{f(x)}{g(x)}$ has the form $\frac00$ or $\frac{\pm\infty}{\pm\infty}$, then
$$\lim\frac{f(x)}{g(x)} = \lim\frac{f'(x)}{g'(x)},$$
provided the right-hand limit exists (or is $\pm\infty$). It works for $x \to a$, one-sided limits and $x \to \pm\infty$.

**Differentiate the top and the bottom separately.** This is not the quotient rule.

Why it works for $\frac00$: near $a$, $f(x) \approx f'(a)(x - a)$ and $g(x) \approx g'(a)(x - a)$ (their tangent lines through 0), so $\frac{f}{g} \approx \frac{f'(a)}{g'(a)}$. Two functions that both hit zero are compared by how fast they hit it.

Examples:
$$\lim_{x \to 0}\frac{e^x - 1}{x} = \lim_{x \to 0}\frac{e^x}{1} = 1, \qquad \lim_{x \to \infty}\frac{\ln x}{x} = \lim_{x \to \infty}\frac{1/x}{1} = 0.$$`,
    ),
    read(
      "Using it well",
      m`**Check the form first, every time.** The rule only applies to $\frac00$ and $\frac{\infty}{\infty}$. Used on anything else it gives wrong answers: $\lim_{x \to 0}\frac{x + 1}{x + 2} = \frac12$ by substitution, but differentiating top and bottom would give $1$.

**You may need it more than once.** If the new limit is still $\frac00$ or $\frac{\infty}{\infty}$, apply the rule again:
$$\lim_{x \to 0}\frac{1 - \cos x}{x^2} = \lim_{x \to 0}\frac{\sin x}{2x} = \lim_{x \to 0}\frac{\cos x}{2} = \frac12.$$

**Simplify between steps** where you can, and don't forget the older tools: sometimes factoring is quicker.

The $\frac{\infty}{\infty}$ case settles which functions grow faster. Applying the rule repeatedly,
$$\lim_{x \to \infty}\frac{x^n}{e^x} = 0 \text{ for every } n, \qquad \lim_{x \to \infty}\frac{\ln x}{x^p} = 0 \text{ for every } p > 0.$$
**Exponentials beat powers, and powers beat logarithms.** It's worth remembering as a fact of life: $e^x$ eventually dwarfs $x^{100}$, and $\sqrt x$ eventually dwarfs $\ln x$.`,
    ),
    read(
      "Other indeterminate forms",
      m`Other limits have forms whose answer isn't obvious either: $0\cdot\infty$, $\infty - \infty$, $1^\infty$, $0^0$ and $\infty^0$. The trick is to rewrite them as $\frac00$ or $\frac{\infty}{\infty}$.

**$0\cdot\infty$: rewrite as a fraction.** $\lim_{x \to 0^+}x\ln x$ is $0\cdot(-\infty)$. Write it as $\frac{\ln x}{1/x}$, now $\frac{-\infty}{\infty}$:
$$\lim_{x \to 0^+}\frac{1/x}{-1/x^2} = \lim_{x \to 0^+}(-x) = 0.$$

**$\infty - \infty$: combine into one fraction**, as in chapter 1.

**Powers ($1^\infty$, $0^0$, $\infty^0$): take logarithms.** For $y = \left(1 + \frac1x\right)^x$ as $x \to \infty$ (form $1^\infty$):
$$\ln y = x\ln\!\left(1 + \tfrac1x\right) = \frac{\ln(1 + 1/x)}{1/x} \to \lim\frac{\frac{-1/x^2}{1 + 1/x}}{-1/x^2} = 1.$$
So $\ln y \to 1$ and $y \to e$. This is the classic limit behind continuously compounded interest: $\left(1 + \frac1n\right)^n \to e$. Remember the last step: you found the limit of $\ln y$, so the answer is $e$ to that power.`,
    ),
    graph(
      "Exponentials win",
      m`$y = \dfrac{x^n}{e^x}$: it rises at first, but for any power $n$ it is eventually crushed towards 0.`,
      {
        fns: [{ expr: "x^n/e^x" }],
        params: [{ name: "n", value: 3, min: 1, max: 6 }],
        x: [0, 20],
        y: [-1, 25],
      },
    ),
    example(
      "Twice in a row",
      m`Find $\displaystyle\lim_{x \to 0}\frac{e^x - 1 - x}{x^2}$.`,
      m`At 0: $\frac{1 - 1 - 0}{0} = \frac00$. Apply the rule: $\dfrac{e^x - 1}{2x}$.`,
      m`Still $\frac00$. Apply it again: $\dfrac{e^x}{2} \to \dfrac12$.`,
    ),
    practice(
      num(
        m`$\displaystyle\lim_{x \to 0}\frac{\sin 3x}{x} = ?$ (with L'Hôpital or without)`,
        3,
        m`$\frac{3\cos 3x}{1} \to 3$.`,
      ),
      num(
        m`$\displaystyle\lim_{x \to 1}\frac{\ln x}{x - 1} = ?$`,
        1,
        m`$\frac{1/x}{1} \to 1$.`,
      ),
      num(
        m`$\displaystyle\lim_{x \to \infty}\frac{x^2}{e^x} = ?$`,
        0,
        m`Twice: $\frac{2x}{e^x}$, then $\frac{2}{e^x} \to 0$.`,
      ),
    ),
    quiz(
      num(
        m`$\displaystyle\lim_{x \to 0}\frac{e^{2x} - 1}{x} = ?$`,
        2,
        m`$\frac{2e^{2x}}{1} \to 2$.`,
      ),
      num(
        m`$\displaystyle\lim_{x \to 0}\frac{1 - \cos 2x}{x^2} = ?$`,
        2,
        m`$\frac{2\sin 2x}{2x} \to \frac{4\cos 2x}{2} = 2$.`,
      ),
      num(
        m`$\displaystyle\lim_{x \to \infty}\frac{\ln x}{\sqrt x} = ?$`,
        0,
        m`$\frac{1/x}{1/(2\sqrt x)} = \frac{2}{\sqrt x} \to 0$.`,
      ),
      choose(
        m`To which limit can L'Hôpital's rule **not** be applied directly?`,
        [
          m`$\lim_{x \to 0}\dfrac{x + 1}{x + 2}$`,
          m`$\lim_{x \to 0}\dfrac{\sin x}{x}$`,
          m`$\lim_{x \to \infty}\dfrac{x}{e^x}$`,
        ],
        0,
        m`It isn't an indeterminate form: just substitute.`,
      ),
      num(
        m`$\displaystyle\lim_{x \to \infty}\left(1 + \frac{2}{x}\right)^x = ?$ (decimal is fine)`,
        Math.exp(2),
        m`$\ln y = x\ln(1 + \frac2x) \to 2$, so $y \to e^2 \approx 7.389$.`,
      ),
    ),
  ),

  lesson(
    "inverse-trig-derivatives",
    "Derivatives of the inverse trigonometric functions",
    "Differentiate arcsin, arccos and arctan, and use them to integrate 1/(1 + x²) and 1/√(1 − x²).",
    read(
      "Arcsine",
      m`Sine isn't one-to-one, so its inverse is defined on a restricted piece: $\sin^{-1}x$ (also written $\arcsin x$) is the angle in $\left[-\frac{\pi}{2}, \frac{\pi}{2}\right]$ whose sine is $x$, for $-1 \le x \le 1$. So $\sin^{-1}\frac12 = \frac{\pi}{6}$ and $\sin^{-1}(-1) = -\frac{\pi}{2}$.

To differentiate $y = \sin^{-1}x$, write $\sin y = x$ and differentiate implicitly:
$$\cos y\,\frac{dy}{dx} = 1 \quad\Longrightarrow\quad \frac{dy}{dx} = \frac{1}{\cos y}.$$
Now express $\cos y$ in terms of $x$: $\cos^2 y = 1 - \sin^2 y = 1 - x^2$, and $\cos y \ge 0$ for $y$ in $\left[-\frac{\pi}{2}, \frac{\pi}{2}\right]$, so $\cos y = \sqrt{1 - x^2}$. Therefore
$$\frac{d}{dx}\sin^{-1}x = \frac{1}{\sqrt{1 - x^2}} \qquad (-1 < x < 1).$$
The slope is 1 at the origin and becomes vertical at $x = \pm1$, matching the graph, a sideways piece of the sine curve.

Arccosine works the same way, with one sign: $\frac{d}{dx}\cos^{-1}x = -\frac{1}{\sqrt{1 - x^2}}$. (Since $\sin^{-1}x + \cos^{-1}x = \frac{\pi}{2}$, their derivatives must add to 0.)`,
    ),
    read(
      "Arctangent",
      m`$\tan^{-1}x$ (or $\arctan x$) is the angle in $\left(-\frac{\pi}{2}, \frac{\pi}{2}\right)$ whose tangent is $x$, defined for **every** real $x$. Its graph is an S-shape that levels off at $\pm\frac{\pi}{2}$: two horizontal asymptotes.

With $\tan y = x$: $\sec^2 y\,\frac{dy}{dx} = 1$, and $\sec^2 y = 1 + \tan^2 y = 1 + x^2$, so
$$\frac{d}{dx}\tan^{-1}x = \frac{1}{1 + x^2}.$$
A remarkable fact: a function defined by trigonometry has a derivative that's a simple rational function, with no trig in sight.

With the chain rule:
$$\frac{d}{dx}\tan^{-1}(g(x)) = \frac{g'(x)}{1 + g(x)^2}, \qquad \frac{d}{dx}\sin^{-1}(g(x)) = \frac{g'(x)}{\sqrt{1 - g(x)^2}}.$$
So $\frac{d}{dx}\tan^{-1}(3x) = \frac{3}{1 + 9x^2}$ and $\frac{d}{dx}\sin^{-1}(x^2) = \frac{2x}{\sqrt{1 - x^4}}$.

For completeness, $\frac{d}{dx}\sec^{-1}x = \frac{1}{|x|\sqrt{x^2 - 1}}$ for $|x| > 1$.`,
    ),
    read(
      "New integrals",
      m`Read backwards, these derivatives give integrals that no earlier rule could do:
$$\int \frac{1}{1 + x^2}\,dx = \tan^{-1}x + C, \qquad \int \frac{1}{\sqrt{1 - x^2}}\,dx = \sin^{-1}x + C.$$
With a constant in place of 1 (a substitution $x = au$ gives them):
$$\int \frac{1}{a^2 + x^2}\,dx = \frac1a\tan^{-1}\frac xa + C, \qquad \int \frac{1}{\sqrt{a^2 - x^2}}\,dx = \sin^{-1}\frac xa + C.$$

A famous consequence: the area under $\frac{1}{1 + x^2}$ from 0 to 1 is
$$\int_0^1 \frac{1}{1 + x^2}\,dx = \tan^{-1}1 - \tan^{-1}0 = \frac{\pi}{4}.$$
A rational function, with nothing circular about it, has $\pi$ hiding in its area. And over the whole line, $\int_{-\infty}^{\infty}\frac{1}{1 + x^2}\,dx = \pi$, an "improper" integral you'll meet properly in Calculus II.

Watch the difference between look-alikes: $\int \frac{1}{1 + x^2}\,dx = \tan^{-1}x + C$, but $\int \frac{2x}{1 + x^2}\,dx = \ln(1 + x^2) + C$ (the top is the bottom's derivative). Check which pattern the integrand fits before reaching for a formula.`,
    ),
    graph(
      "Arctangent and its slope",
      m`$y = \tan^{-1}x$ levels off at $\pm\frac{\pi}{2}$, and its derivative $\frac{1}{1 + x^2}$ is a bump: steepest at 0, flattening out on both sides. The shaded area from 0 to 1 is $\frac{\pi}{4}$.`,
      {
        fns: [
          { expr: "arctan(x)" },
          { expr: "1/(1 + x^2)", color: "#e0823a", area: { a: 0, b: 1 } },
        ],
        x: [-6, 6],
        y: [-2, 2],
      },
    ),
    example(
      "Completing the square to reach arctan",
      m`Find $\displaystyle\int \frac{1}{x^2 + 4x + 13}\,dx$.`,
      m`Complete the square: $x^2 + 4x + 13 = (x + 2)^2 + 9$.`,
      m`With $u = x + 2$: $\displaystyle\int \frac{1}{u^2 + 3^2}\,du = \frac13\tan^{-1}\frac u3 + C$.`,
      m`So the answer is $\tfrac13\tan^{-1}\!\left(\dfrac{x + 2}{3}\right) + C$.`,
    ),
    practice(
      expr(
        m`$\dfrac{d}{dx}\tan^{-1}(2x) = ?$`,
        "2/(1 + 4x^2)",
        m`$\frac{2}{1 + (2x)^2}$.`,
      ),
      num(
        m`$\displaystyle\int_0^{1/2} \frac{1}{\sqrt{1 - x^2}}\,dx = ?$ (decimal is fine)`,
        Math.PI / 6,
        m`$\sin^{-1}\frac12 - 0 = \frac{\pi}{6}$.`,
      ),
      expr(
        m`$\displaystyle\int \frac{1}{9 + x^2}\,dx = ?$`,
        "arctan(x/3)/3",
        m`$\frac13\tan^{-1}\frac x3$.`,
        { upToConstant: true },
      ),
    ),
    quiz(
      expr(
        m`$\dfrac{d}{dx}\sin^{-1}(3x) = ?$`,
        "3/sqrt(1 - 9x^2)",
        m`$\frac{3}{\sqrt{1 - (3x)^2}}$.`,
        { domain: [-0.3, 0.3] },
      ),
      expr(
        m`$\dfrac{d}{dx}\left(x\tan^{-1}x\right) = ?$`,
        "arctan(x) + x/(1 + x^2)",
        m`Product rule.`,
      ),
      num(
        m`$\displaystyle\int_0^{1} \frac{4}{1 + x^2}\,dx = ?$ (decimal is fine)`,
        Math.PI,
        m`$4\cdot\frac{\pi}{4}$.`,
      ),
      choose(
        m`$\displaystyle\int \frac{x}{1 + x^2}\,dx$ is…`,
        [
          m`$\tfrac12\ln(1 + x^2) + C$`,
          m`$\tan^{-1}x + C$`,
          m`$x\tan^{-1}x + C$`,
        ],
        0,
        m`The top is half the bottom's derivative: a logarithm, not an arctangent.`,
      ),
      num(
        m`What is $\displaystyle\lim_{x \to \infty}\tan^{-1}x$? (decimal is fine)`,
        Math.PI / 2,
        m`The horizontal asymptote $y = \frac{\pi}{2}$.`,
      ),
    ),
  ),

  chapterTest(
    "transcendental-test",
    "Chapter 5 test",
    m`This test covers the chapter: derivatives and integrals with $\ln$, logarithmic differentiation, derivatives and integrals of exponentials, growth and decay, derivatives of inverse functions, L'Hôpital's rule and indeterminate forms, and the inverse trigonometric functions.

There are no hints. You need 70% to pass, and you can take it again.`,
    expr(
      m`$\dfrac{d}{dx}\ln\!\left(x^3 + 1\right) = ?$`,
      "3x^2/(x^3 + 1)",
      m`$\frac{g'}{g}$.`,
      { domain: [0, 3] },
    ),
    expr(
      m`$\displaystyle\int \frac{1}{2x + 1}\,dx = ?$ (for $x > 0$)`,
      "ln(2x + 1)/2",
      m`$u = 2x + 1$: $\frac12\ln|2x + 1|$.`,
      { upToConstant: true, domain: [0.5, 3] },
    ),
    expr(
      m`$\dfrac{d}{dx}\left(e^{-x}\cos x\right) = ?$`,
      "-e^(-x)*(cos(x) + sin(x))",
      m`$-e^{-x}\cos x - e^{-x}\sin x$.`,
    ),
    expr(
      m`$\displaystyle\int x e^{-x^2}\,dx = ?$`,
      "-e^(-x^2)/2",
      m`$u = -x^2$, $x\,dx = -\frac12du$.`,
      { upToConstant: true },
    ),
    num(
      m`A sample decays with half-life 10 years. What fraction remains after 30 years?`,
      0.125,
      m`Three half-lives: $\left(\frac12\right)^3$.`,
    ),
    num(
      m`$f(x) = x^5 + x$ has $f(1) = 2$. What is $(f^{-1})'(2)$? (decimal is fine)`,
      1 / 6,
      m`$\frac{1}{f'(1)} = \frac{1}{5 + 1}$.`,
    ),
    num(
      m`$\displaystyle\lim_{x \to 0}\frac{\tan x}{x} = ?$`,
      1,
      m`$\frac{\sec^2 x}{1} \to 1$.`,
    ),
    num(
      m`$\displaystyle\lim_{x \to \infty}\frac{x^3}{e^{x}} = ?$`,
      0,
      m`Exponentials beat powers.`,
    ),
    num(
      m`$\displaystyle\lim_{x \to 0^+} x^2\ln x = ?$`,
      0,
      m`$\frac{\ln x}{x^{-2}} \to \frac{1/x}{-2x^{-3}} = -\frac{x^2}{2} \to 0$.`,
    ),
    expr(
      m`$\dfrac{d}{dx}\tan^{-1}\!\left(x^2\right) = ?$`,
      "2x/(1 + x^4)",
      m`$\frac{2x}{1 + (x^2)^2}$.`,
    ),
    num(
      m`$\displaystyle\int_0^{\sqrt3} \frac{1}{1 + x^2}\,dx = ?$ (decimal is fine)`,
      Math.PI / 3,
      m`$\tan^{-1}\sqrt3 = \frac{\pi}{3}$.`,
    ),
    num(
      m`$y = x^{2x}$. What is $y'(1)$?`,
      2,
      m`$\ln y = 2x\ln x$, $\frac{y'}{y} = 2\ln x + 2$; at 1, $y = 1$ so $y' = 2$.`,
    ),
  ),
);
