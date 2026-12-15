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

/** Chapter 2: the derivative. */
export const CH2 = chapter(
  "derivative",
  "The derivative",
  "Slopes of tangent lines and instantaneous rates of change, the derivative as a function, the rules that make differentiating quick, the chain rule, and rates that are linked to each other.",

  lesson(
    "tangent-lines",
    "Tangent lines and rates of change",
    "Find the slope of a curve at a point as a limit of secant slopes, and read it as an instantaneous rate of change.",
    read(
      "From secant to tangent",
      m`A straight line has one slope everywhere. A curve doesn't: $y = x^2$ is flat at the origin and steep further out. So what does "the slope of a curve at a point" mean?

Pick the point $P = (a, f(a))$ and a second point $Q = (a + h, f(a + h))$ on the curve. The line through them is a **secant**, and its slope is
$$m_{\text{sec}} = \frac{f(a + h) - f(a)}{h}.$$
Now slide $Q$ along the curve towards $P$ by letting $h \to 0$. The secant swings round and settles on one line through $P$: the **tangent line**. Its slope is the limit
$$m_{\text{tan}} = \lim_{h \to 0} \frac{f(a + h) - f(a)}{h}.$$
This limit always has the form $\frac00$ (that's exactly why we needed the last chapter) and you work it out by expanding and cancelling the $h$.

For $f(x) = x^2$ at $a = 3$:
$$\frac{(3 + h)^2 - 9}{h} = \frac{6h + h^2}{h} = 6 + h \to 6.$$
The tangent at $(3, 9)$ has slope 6, so its equation is $y - 9 = 6(x - 3)$, or $y = 6x - 9$.`,
    ),
    read(
      "Velocity: the same limit in motion",
      m`Suppose an object moves along a line and $s(t)$ is its position at time $t$. Over the time interval from $t$ to $t + h$ it moves $s(t + h) - s(t)$, so its **average velocity** is
$$\frac{s(t + h) - s(t)}{h}.$$
That's a secant slope on the graph of $s$. Shrink the interval and you get the **instantaneous velocity**:
$$v(t) = \lim_{h \to 0} \frac{s(t + h) - s(t)}{h},$$
the slope of the tangent to the position graph. A speedometer shows this number.

A stone dropped from a cliff falls $s(t) = 4.9t^2$ metres in $t$ seconds. Its velocity at $t = 2$:
$$\frac{4.9(2 + h)^2 - 4.9(4)}{h} = \frac{4.9(4h + h^2)}{h} = 4.9(4 + h) \to 19.6 \text{ m/s}.$$

The same mathematics measures any **instantaneous rate of change**: how fast a population grows, a cost rises with production, a temperature falls. The average rate of change of $y = f(x)$ over $[a, a + h]$ is the secant slope; the instantaneous rate at $a$ is the tangent slope. Its units are units of $y$ per unit of $x$.`,
    ),
    read(
      "The derivative at a point",
      m`This limit is so important it gets a name. The **derivative of $f$ at $a$** is
$$f'(a) = \lim_{h \to 0} \frac{f(a + h) - f(a)}{h},$$
provided the limit exists. Equivalently, writing $x = a + h$:
$$f'(a) = \lim_{x \to a} \frac{f(x) - f(a)}{x - a}.$$

$f'(a)$ is at once:
- the **slope of the tangent** to $y = f(x)$ at $x = a$,
- the **instantaneous rate of change** of $f$ at $a$,
- the **velocity** at time $a$, if $f$ is a position.

And the tangent line at $a$ is
$$y = f(a) + f'(a)(x - a).$$

Example: $f(x) = \frac1x$ at $a = 2$.
$$\frac{\frac{1}{2 + h} - \frac12}{h} = \frac{\frac{2 - (2 + h)}{2(2 + h)}}{h} = \frac{-1}{2(2 + h)} \to -\frac14.$$
So $f'(2) = -\frac14$: the curve is falling there, gently.`,
    ),
    graph(
      "A tangent line",
      m`The tangent to $y = x^3 - 3x$ at $x = 2$, with its slope. Its slope is $f'(2) = 9$: work it out from the definition and check.`,
      {
        fns: [{ expr: "x^3 - 3*x", tangent: 2 }],
        x: [-3, 3],
        y: [-6, 8],
      },
    ),
    example(
      "A tangent line from the definition",
      m`Find the tangent line to $f(x) = x^2 - 4x$ at $x = 1$.`,
      m`$f(1) = -3$.`,
      m`$\dfrac{f(1 + h) - f(1)}{h} = \dfrac{(1 + h)^2 - 4(1 + h) + 3}{h} = \dfrac{h^2 - 2h}{h} = h - 2 \to -2$.`,
      m`So $f'(1) = -2$ and the tangent is $y = -3 - 2(x - 1)$, that is $y = -2x - 1$.`,
    ),
    practice(
      num(
        m`Use the definition: for $f(x) = x^2$, what is $f'(5)$?`,
        10,
        m`$\frac{(5 + h)^2 - 25}{h} = 10 + h \to 10$.`,
      ),
      num(
        m`$s(t) = t^2 + t$ metres. What is the average velocity from $t = 1$ to $t = 3$?`,
        5,
        m`$\frac{s(3) - s(1)}{2} = \frac{12 - 2}{2} = 5$ m/s.`,
      ),
      expr(
        m`Write the tangent line to $y = x^2$ at $x = -1$ as $y = \ldots$`,
        "-2x - 1",
        m`Slope $-2$, through $(-1, 1)$: $y = 1 - 2(x + 1)$.`,
      ),
    ),
    quiz(
      num(
        m`For $f(x) = 3x^2$, what is $f'(1)$?`,
        6,
        m`$\frac{3(1 + h)^2 - 3}{h} = 6 + 3h \to 6$.`,
      ),
      num(
        m`For $f(x) = \dfrac1x$, what is $f'(1)$?`,
        -1,
        m`$\frac{\frac{1}{1 + h} - 1}{h} = \frac{-1}{1 + h} \to -1$.`,
      ),
      num(
        m`A ball's height is $s(t) = 20t - 5t^2$. What is its velocity at $t = 1$?`,
        10,
        m`$\frac{s(1 + h) - s(1)}{h} = 10 - 5h \to 10$ m/s.`,
      ),
      choose(
        m`The slope of a secant line is…`,
        [
          m`an average rate of change`,
          m`an instantaneous rate of change`,
          m`always 0`,
        ],
        0,
        m`It's the change in $y$ over the change in $x$ across an interval.`,
      ),
      expr(
        m`The tangent to $y = x^3$ at $x = 1$, as $y = \ldots$`,
        "3x - 2",
        m`$f'(1) = 3$ and $f(1) = 1$: $y = 1 + 3(x - 1)$.`,
      ),
    ),
  ),

  lesson(
    "derivative-function",
    "The derivative as a function",
    "Find f'(x) for every x from the definition, read the graph of f' from the graph of f, and spot points where a function isn't differentiable.",
    read(
      "A slope for every x",
      m`So far we've found the slope at one point at a time. Do the work with a general $x$ instead, and you get the slope at **every** point at once, as a new function:
$$f'(x) = \lim_{h \to 0} \frac{f(x + h) - f(x)}{h}.$$
This is **the derivative of $f$**. Finding it is called **differentiating**.

For $f(x) = x^2$:
$$\frac{(x + h)^2 - x^2}{h} = \frac{2xh + h^2}{h} = 2x + h \to 2x.$$
So $f'(x) = 2x$, and the slope at 3 is 6, at $-1$ is $-2$, with no new work.

For $f(x) = \sqrt{x}$, rationalise:
$$\frac{\sqrt{x + h} - \sqrt x}{h}\cdot\frac{\sqrt{x + h} + \sqrt x}{\sqrt{x + h} + \sqrt x} = \frac{1}{\sqrt{x + h} + \sqrt x} \to \frac{1}{2\sqrt x}.$$

**Notation.** If $y = f(x)$, these all mean the derivative:
$$f'(x), \quad y', \quad \frac{dy}{dx}, \quad \frac{d}{dx}f(x).$$
The Leibniz notation $\frac{dy}{dx}$ recalls where it came from, a change in $y$ over a change in $x$, made tiny. The value at a point can be written $\left.\frac{dy}{dx}\right|_{x = a}$.`,
    ),
    read(
      "Reading f' from the graph of f",
      m`You can sketch $f'$ without a formula by estimating slopes along the graph of $f$:

- Where $f$ is **rising**, $f' > 0$; where it's **falling**, $f' < 0$.
- At a peak or valley with a smooth top, the tangent is flat, so $f' = 0$.
- Where $f$ is steep, $|f'|$ is large; where it's nearly flat, $f'$ is near 0.

So for a parabola opening upward, $f'$ is negative on the left, 0 at the vertex, positive on the right: a rising straight line, which is exactly $2x$ for $x^2$.

Going the other way is useful too: the sign of $f'$ tells you where $f$ rises and falls. A whole chapter will be built on this.

**Units.** $f'$ has the units of $f$ divided by the units of $x$. If $V(t)$ is the volume of water in a tank in litres and $t$ is in minutes, $V'(t)$ is in litres per minute, and $V'(5) = -2$ means the tank is draining at 2 L/min at the 5-minute mark.`,
    ),
    read(
      "When the derivative fails to exist",
      m`$f$ is **differentiable at $a$** if $f'(a)$ exists, and differentiable on an interval if it's differentiable at every point of it. Three things stop a derivative existing:

1. **A corner.** $|x|$ at 0: the slope is $-1$ just left and $1$ just right, so the limit of difference quotients has different one-sided values.
2. **A vertical tangent.** $\sqrt[3]{x}$ at 0: the curve passes through smoothly but stands straight up, and the difference quotients go to $\infty$.
3. **A discontinuity.** A jump or a hole has no tangent at all.

That last one is a theorem: **if $f$ is differentiable at $a$, then $f$ is continuous at $a$.** The reason is that
$$f(a + h) - f(a) = \frac{f(a + h) - f(a)}{h}\cdot h \to f'(a)\cdot 0 = 0.$$
The reverse is false: $|x|$ is continuous at 0 but not differentiable there. Differentiable is the stronger, smoother condition.`,
    ),
    graph(
      "A function and its derivative",
      m`The blue curve is $y = x^3 - 3x$; the orange curve is its derivative, drawn by the graph. Where the blue curve turns, the orange one crosses zero.`,
      {
        fns: [{ expr: "x^3 - 3*x", derivative: true }],
        x: [-3, 3],
        y: [-6, 8],
      },
    ),
    example(
      "A derivative from the definition",
      m`Find $f'(x)$ for $f(x) = x^2 + 3x$.`,
      m`$f(x + h) - f(x) = (x^2 + 2xh + h^2 + 3x + 3h) - (x^2 + 3x) = 2xh + h^2 + 3h$.`,
      m`Divide by $h$: $2x + h + 3$.`,
      m`Let $h \to 0$: $f'(x) = 2x + 3$.`,
    ),
    practice(
      expr(
        m`From the definition, $\dfrac{d}{dx}\left(x^2 - 5x\right) = ?$`,
        "2x - 5",
        m`$\frac{2xh + h^2 - 5h}{h} \to 2x - 5$.`,
      ),
      choose(
        m`Where is $f(x) = |x - 2|$ not differentiable?`,
        [m`$x = 2$`, m`$x = 0$`, m`nowhere`],
        0,
        m`It has a corner at 2.`,
      ),
      choose(
        m`$f$ is rising for $x < 1$ and falling for $x > 1$, smoothly. Then $f'(1)$ is…`,
        [m`positive`, m`0`, m`negative`],
        1,
        m`A smooth peak has a flat tangent.`,
      ),
    ),
    quiz(
      expr(
        m`From the definition, the derivative of $f(x) = 4x^2$ is…`,
        "8x",
        m`$\frac{4(2xh + h^2)}{h} \to 8x$.`,
      ),
      expr(
        m`From the definition, the derivative of $f(x) = \dfrac{1}{x}$ is…`,
        "-1/x^2",
        m`$\frac{\frac{1}{x + h} - \frac1x}{h} = \frac{-1}{x(x + h)} \to -\frac{1}{x^2}$.`,
        { domain: [0.5, 3] },
      ),
      choose(
        m`Which statement is true?`,
        [
          m`Every continuous function is differentiable.`,
          m`Every differentiable function is continuous.`,
          m`A function with a corner is discontinuous there.`,
        ],
        1,
        m`Differentiable implies continuous, not the other way round.`,
      ),
      choose(
        m`$V(t)$ is the volume of air in a balloon in cm³, with $t$ in seconds. The units of $V'(t)$ are…`,
        [m`cm³`, m`cm³/s`, m`s/cm³`],
        1,
        m`Units of $V$ per unit of $t$.`,
      ),
      choose(
        m`$\sqrt[3]{x}$ at $x = 0$…`,
        [
          m`has a vertical tangent, so no derivative`,
          m`has a corner`,
          m`has derivative 0`,
        ],
        0,
        m`The curve is smooth but vertical there.`,
      ),
    ),
  ),

  lesson(
    "differentiation-rules",
    "Rules of differentiation",
    "Differentiate polynomials and powers at a glance, and use the product and quotient rules.",
    read(
      "The power rule and friends",
      m`Using the definition every time is slow. A handful of rules, each proved once from the definition, make differentiation quick.

**Constants.** $\frac{d}{dx}c = 0$: a horizontal line has slope 0.

**The power rule.** For any real number $n$,
$$\frac{d}{dx}x^n = nx^{n - 1}.$$
Bring the power down and reduce it by one. For a positive whole number $n$ you can see why from the binomial expansion: $(x + h)^n = x^n + nx^{n - 1}h + (\text{terms with } h^2)$, so the difference quotient is $nx^{n - 1}$ plus things that vanish. It works for any power, though:

- $\frac{d}{dx}x^5 = 5x^4$
- $\frac{d}{dx}\sqrt x = \frac{d}{dx}x^{1/2} = \frac12x^{-1/2} = \frac{1}{2\sqrt x}$
- $\frac{d}{dx}\frac{1}{x^3} = \frac{d}{dx}x^{-3} = -3x^{-4}$

Rewrite roots and fractions as powers first.

**Constant multiples and sums.** $\frac{d}{dx}[cf] = cf'$ and $\frac{d}{dx}[f \pm g] = f' \pm g'$. Together these let you differentiate any polynomial term by term:
$$\frac{d}{dx}\left(4x^3 - 2x^2 + 7x - 9\right) = 12x^2 - 4x + 7.$$`,
    ),
    read(
      "Higher derivatives",
      m`The derivative of a function is another function, so you can differentiate again. The **second derivative** $f''$ is the derivative of $f'$, and so on:
$$f'' = \frac{d^2y}{dx^2}, \quad f''' = \frac{d^3y}{dx^3}, \quad f^{(4)}, \ldots$$
For $f(x) = x^4$: $f' = 4x^3$, $f'' = 12x^2$, $f''' = 24x$, $f^{(4)} = 24$, and every derivative after that is 0.

The second derivative has a physical meaning: if $s(t)$ is position, $s'(t) = v(t)$ is velocity, and $s''(t) = v'(t) = a(t)$ is **acceleration**, the rate at which velocity changes. A stone dropped near the Earth has $s(t) = 4.9t^2$, so $v(t) = 9.8t$ and $a(t) = 9.8$ m/s², the acceleration due to gravity, the same at every moment.

Geometrically, $f''$ measures how the slope is changing: whether the graph bends upward or downward. That's the subject of the next chapter.`,
    ),
    read(
      "Products and quotients",
      m`The derivative of a product is **not** the product of the derivatives: $\frac{d}{dx}(x \cdot x) = 2x$, not $1 \cdot 1$. The correct rules are:

**Product rule.**
$$\frac{d}{dx}[f g] = f'g + fg'.$$
"Derivative of the first times the second, plus the first times the derivative of the second." To see why, think of $fg$ as the area of a rectangle with sides $f$ and $g$. When both grow a little, the area grows by a strip $f'\,dx \cdot g$ along one side and $f \cdot g'\,dx$ along the other; the tiny corner is negligible.

**Quotient rule.**
$$\frac{d}{dx}\left[\frac{f}{g}\right] = \frac{f'g - fg'}{g^2}.$$
Mind the order on top: derivative of the top comes first, and there's a minus sign.

Examples:
$$\frac{d}{dx}\left[(x^2 + 1)(3x - 2)\right] = 2x(3x - 2) + (x^2 + 1)(3) = 9x^2 - 4x + 3,$$
$$\frac{d}{dx}\left[\frac{x}{x^2 + 1}\right] = \frac{1\cdot(x^2 + 1) - x\cdot 2x}{(x^2 + 1)^2} = \frac{1 - x^2}{(x^2 + 1)^2}.$$
Before reaching for the quotient rule, check whether simplifying is easier: $\frac{x^3 + x}{x} = x^2 + 1$ (for $x \ne 0$) has derivative $2x$, no rule needed.`,
    ),
    graph(
      "The power rule, seen",
      m`$y = x^n$ and its derivative $nx^{n-1}$, drawn by the graph. Try $n = 2$, $n = 3$, and $n = 0.5$.`,
      {
        fns: [{ expr: "x^n", derivative: true }],
        params: [{ name: "n", value: 2, min: 0.5, max: 4 }],
        x: [0, 3],
        y: [-1, 10],
      },
    ),
    example(
      "Rewrite, then differentiate",
      m`Differentiate $y = \dfrac{3}{x^2} + 4\sqrt{x} - \dfrac{x}{2}$.`,
      m`Rewrite as powers: $y = 3x^{-2} + 4x^{1/2} - \tfrac12x$.`,
      m`Power rule term by term: $y' = -6x^{-3} + 2x^{-1/2} - \tfrac12$.`,
      m`Back in friendlier form: $y' = -\dfrac{6}{x^3} + \dfrac{2}{\sqrt x} - \dfrac12$.`,
    ),
    practice(
      expr(
        m`$\dfrac{d}{dx}\left(2x^5 - 3x^2 + x - 8\right) = ?$`,
        "10x^4 - 6x + 1",
        m`Power rule on each term.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\left(x^2\cdot(x^3 + 1)\right) = ?$`,
        "5x^4 + 2x",
        m`Product rule: $2x(x^3 + 1) + x^2(3x^2)$. (Or expand first.)`,
      ),
      expr(
        m`$\dfrac{d}{dx}\dfrac{x + 1}{x - 1} = ?$`,
        "-2/(x - 1)^2",
        m`$\frac{1(x - 1) - (x + 1)(1)}{(x - 1)^2} = \frac{-2}{(x - 1)^2}$.`,
      ),
    ),
    quiz(
      expr(
        m`$\dfrac{d}{dx}\sqrt[3]{x^2} = ?$`,
        "(2/3)*x^(-1/3)",
        m`$x^{2/3}$ gives $\frac23x^{-1/3}$.`,
        { domain: [0.5, 3] },
      ),
      num(
        m`$f(x) = x^4 - 2x$. What is $f''(1)$?`,
        12,
        m`$f' = 4x^3 - 2$, $f'' = 12x^2$.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\left[(2x + 1)(x^2 - 3)\right] = ?$`,
        "6x^2 + 2x - 6",
        m`$2(x^2 - 3) + (2x + 1)(2x) = 6x^2 + 2x - 6$.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\dfrac{1}{x^2 + 1} = ?$`,
        "-2x/(x^2 + 1)^2",
        m`Quotient rule with top 1: $\frac{0 - 2x}{(x^2 + 1)^2}$.`,
      ),
      num(
        m`$s(t) = t^3 - 6t^2$ metres. What is the acceleration at $t = 3$ (in m/s²)?`,
        6,
        m`$a = s'' = 6t - 12$, so $a(3) = 6$.`,
      ),
      choose(
        m`Which is the quotient rule for $\frac{f}{g}$?`,
        [
          m`$\dfrac{f'g - fg'}{g^2}$`,
          m`$\dfrac{fg' - f'g}{g^2}$`,
          m`$\dfrac{f'}{g'}$`,
        ],
        0,
        m`Derivative of the top first, then minus.`,
      ),
    ),
  ),

  lesson(
    "chain-rule",
    "Trigonometric derivatives and the chain rule",
    "Differentiate the trig functions, and differentiate compositions with the chain rule.",
    read(
      "Derivatives of sine and cosine",
      m`From the definition and the limit $\frac{\sin h}{h} \to 1$ of the last chapter (with its partner $\frac{\cos h - 1}{h} \to 0$), you can show
$$\frac{d}{dx}\sin x = \cos x, \qquad \frac{d}{dx}\cos x = -\sin x.$$
These need $x$ in **radians**: it's radians that make $\frac{\sin h}{h} \to 1$.

They make sense on the graphs. At $x = 0$ sine is rising with slope 1, and $\cos 0 = 1$. At $x = \frac{\pi}{2}$ sine peaks, slope 0, and $\cos\frac{\pi}{2} = 0$. Cosine's slope is the negative of sine: falling when sine is positive.

The other four follow from the quotient rule. For example $\tan x = \frac{\sin x}{\cos x}$ gives
$$\frac{d}{dx}\tan x = \frac{\cos x\cos x - \sin x(-\sin x)}{\cos^2 x} = \frac{1}{\cos^2 x} = \sec^2 x.$$
The full set:
$$(\tan x)' = \sec^2 x, \quad (\sec x)' = \sec x\tan x, \quad (\cot x)' = -\csc^2 x, \quad (\csc x)' = -\csc x\cot x.$$
A memory aid: the "co" functions get a minus sign.`,
    ),
    read(
      "The chain rule",
      m`How do you differentiate $(x^2 + 1)^{10}$ or $\sin(3x)$? Expanding is hopeless or impossible. These are **compositions**: an inside function fed into an outside one. The **chain rule** says
$$\frac{d}{dx}f(g(x)) = f'(g(x))\cdot g'(x).$$
**Derivative of the outside, evaluated at the inside, times the derivative of the inside.**

In Leibniz notation, with $y = f(u)$ and $u = g(x)$:
$$\frac{dy}{dx} = \frac{dy}{du}\cdot\frac{du}{dx}.$$
It reads like fractions cancelling, which is a good memory aid (though $du$ isn't really a number). It's also common sense about rates: if $y$ changes 3 times as fast as $u$, and $u$ changes 2 times as fast as $x$, then $y$ changes 6 times as fast as $x$.

Examples:
- $\frac{d}{dx}(x^2 + 1)^{10} = 10(x^2 + 1)^9 \cdot 2x = 20x(x^2 + 1)^9$
- $\frac{d}{dx}\sin(3x) = \cos(3x)\cdot 3$
- $\frac{d}{dx}\sqrt{1 - x^2} = \frac{1}{2\sqrt{1 - x^2}}\cdot(-2x) = \frac{-x}{\sqrt{1 - x^2}}$`,
    ),
    read(
      "Chains of three or more, and mixed rules",
      m`For a longer chain, peel the layers from the outside in, multiplying a derivative for each:
$$\frac{d}{dx}\sin^3(2x) = 3\sin^2(2x)\cdot\cos(2x)\cdot 2.$$
Here the outside is "cube", then "sine", then "$2x$". Writing $\sin^3(2x)$ as $[\sin(2x)]^3$ makes the order clear.

The chain rule combines with the others. $\frac{d}{dx}\left[x^2\cos(5x)\right]$ is a product, and one factor needs the chain rule:
$$2x\cos(5x) + x^2\cdot(-\sin(5x))\cdot 5 = 2x\cos 5x - 5x^2\sin 5x.$$

A very common special case is the **general power rule**:
$$\frac{d}{dx}[g(x)]^n = n[g(x)]^{n - 1}\cdot g'(x).$$

The most frequent mistake is forgetting the inside derivative: $\frac{d}{dx}\sin(x^2)$ is $2x\cos(x^2)$, not $\cos(x^2)$. A quick check: if the inside is anything other than plain $x$, there must be a factor for it.`,
    ),
    graph(
      "Faster waves, steeper slopes",
      m`$y = \sin(kx)$ and its derivative $k\cos(kx)$: squeeze the wave by raising $k$, and the slopes get $k$ times steeper. That factor $k$ is the chain rule.`,
      {
        fns: [{ expr: "sin(k*x)", derivative: true }],
        params: [{ name: "k", value: 2, min: 0.5, max: 4 }],
        x: [-4, 4],
        y: [-4.5, 4.5],
      },
    ),
    example(
      "Inside and outside",
      m`Differentiate $y = \tan\!\left(x^3\right)$ and $y = \cos^2 x$.`,
      m`For $\tan(x^3)$: the outside is $\tan$, whose derivative is $\sec^2$; the inside is $x^3$. So $y' = \sec^2(x^3)\cdot 3x^2$.`,
      m`For $\cos^2 x = (\cos x)^2$: the outside is squaring, the inside is $\cos x$. So $y' = 2\cos x\cdot(-\sin x) = -2\sin x\cos x$ (which is also $-\sin 2x$).`,
    ),
    practice(
      expr(
        m`$\dfrac{d}{dx}(3x + 2)^5 = ?$`,
        "15(3x + 2)^4",
        m`$5(3x + 2)^4 \cdot 3$.`,
      ),
      expr(m`$\dfrac{d}{dx}\cos(4x) = ?$`, "-4sin(4x)", m`$-\sin(4x)\cdot 4$.`),
      expr(
        m`$\dfrac{d}{dx}\sqrt{x^2 + 9} = ?$`,
        "x/sqrt(x^2 + 9)",
        m`$\frac{1}{2\sqrt{x^2 + 9}}\cdot 2x$.`,
      ),
    ),
    quiz(
      expr(
        m`$\dfrac{d}{dx}\left(x\sin x\right) = ?$`,
        "sin(x) + x*cos(x)",
        m`Product rule.`,
      ),
      expr(
        m`$\dfrac{d}{dx}\sin\!\left(x^2\right) = ?$`,
        "2x*cos(x^2)",
        m`Outside $\sin$, inside $x^2$.`,
      ),
      expr(
        m`$\dfrac{d}{dx}(1 - 2x)^{-3} = ?$`,
        "6(1 - 2x)^(-4)",
        m`$-3(1 - 2x)^{-4}\cdot(-2)$.`,
        { domain: [-2, 0.3] },
      ),
      expr(m`$\dfrac{d}{dx}\sec x = ?$`, "sec(x)*tan(x)", m`One of the six.`, {
        domain: [-1.2, 1.2],
      }),
      num(
        m`$f(x) = \sin^2 x$. What is $f'\!\left(\tfrac{\pi}{4}\right)$?`,
        1,
        m`$f' = 2\sin x\cos x$, which is $2\cdot\frac{\sqrt2}{2}\cdot\frac{\sqrt2}{2} = 1$.`,
      ),
      num(
        m`If $f(2) = 3$, $f'(2) = 4$ and $g'(3) = 5$, what is $(g \circ f)'(2)$?`,
        20,
        m`$g'(f(2))\cdot f'(2) = g'(3)\cdot 4 = 20$.`,
      ),
    ),
  ),

  lesson(
    "related-rates",
    "Implicit differentiation and related rates",
    "Differentiate equations in x and y without solving for y, and find how fast one quantity changes from how fast another does.",
    read(
      "Implicit differentiation",
      m`Not every curve is $y = f(x)$. The circle $x^2 + y^2 = 25$ fails the vertical line test, and some equations, like $x^3 + y^3 = 6xy$, can't be solved for $y$ in any useful way. Yet the curve still has tangent lines. **Implicit differentiation** finds their slopes without solving.

The idea: treat $y$ as some function of $x$ (near the point you care about), differentiate **both sides** of the equation with respect to $x$, and remember the chain rule whenever you differentiate something with $y$ in it:
$$\frac{d}{dx}y^2 = 2y\frac{dy}{dx}.$$
Then solve the result for $\frac{dy}{dx}$.

For the circle:
$$2x + 2y\frac{dy}{dx} = 0 \quad\Longrightarrow\quad \frac{dy}{dx} = -\frac{x}{y}.$$
At $(3, 4)$ the slope is $-\frac34$. (Geometry agrees: the tangent is perpendicular to the radius, whose slope is $\frac43$.)

The answer usually involves both $x$ and $y$; that's normal. Products of $x$ and $y$ need the product rule: $\frac{d}{dx}(xy) = y + x\frac{dy}{dx}$.`,
    ),
    read(
      "Related rates",
      m`In many problems several quantities change over **time**, tied together by an equation. Differentiating the equation with respect to $t$ ties their **rates** together, so knowing one rate gives you another.

A standard method:

1. **Draw a picture** and name every quantity that changes with a letter.
2. **Write down** the rate you know and the rate you want, as derivatives with respect to $t$.
3. **Find an equation** relating the quantities (geometry: Pythagoras, area, volume, similar triangles).
4. **Differentiate** both sides with respect to $t$, using the chain rule.
5. **Only now substitute** the numbers for the moment in question, and solve.

Substituting before differentiating is the classic mistake: it freezes quantities that are actually changing.

Example: a circular ripple's radius grows at 2 cm/s. How fast is its area growing when the radius is 10 cm? $A = \pi r^2$, so $\frac{dA}{dt} = 2\pi r\frac{dr}{dt} = 2\pi(10)(2) = 40\pi \approx 126$ cm²/s.`,
    ),
    read(
      "A ladder problem",
      m`A 5 m ladder leans against a wall. Its foot slides away from the wall at 0.3 m/s. How fast is the top sliding down when the foot is 3 m from the wall?

Let $x$ be the distance of the foot from the wall and $y$ the height of the top. Pythagoras ties them together at every moment:
$$x^2 + y^2 = 25.$$
We know $\frac{dx}{dt} = 0.3$ and want $\frac{dy}{dt}$. Differentiate with respect to $t$:
$$2x\frac{dx}{dt} + 2y\frac{dy}{dt} = 0.$$
Now substitute the moment: $x = 3$, so $y = 4$:
$$2(3)(0.3) + 2(4)\frac{dy}{dt} = 0 \quad\Longrightarrow\quad \frac{dy}{dt} = -0.225 \text{ m/s}.$$
The minus sign says $y$ is decreasing: the top slides down at 0.225 m/s. Notice the top moves slower than the foot at this moment, and faster later on, as $y$ gets small.`,
    ),
    graph(
      "A tangent to a circle",
      m`The circle $x^2 + y^2 = 25$ and its tangent at $(3, 4)$, whose slope $-\frac{x}{y} = -\frac34$ came from implicit differentiation.`,
      {
        fns: [
          { expr: "x^2 + y^2 = 25", kind: "xy" },
          { expr: "4 - 0.75*(x - 3)" },
        ],
        x: [-8, 8],
        y: [-6, 8],
        points: [{ x: 3, y: 4, label: "(3, 4)" }],
      },
    ),
    example(
      "Implicit differentiation with a product",
      m`Find $\dfrac{dy}{dx}$ on the curve $x^2 + xy + y^2 = 7$, and the slope at $(1, 2)$.`,
      m`Differentiate each term: $2x + \left(y + x\dfrac{dy}{dx}\right) + 2y\dfrac{dy}{dx} = 0$.`,
      m`Collect the $\frac{dy}{dx}$ terms: $(x + 2y)\dfrac{dy}{dx} = -(2x + y)$, so $\dfrac{dy}{dx} = -\dfrac{2x + y}{x + 2y}$.`,
      m`At $(1, 2)$: $-\dfrac{2 + 2}{1 + 4} = -\dfrac45$.`,
    ),
    practice(
      num(
        m`On $x^2 + y^2 = 100$, what is $\dfrac{dy}{dx}$ at $(6, 8)$?`,
        -0.75,
        m`$-\frac{x}{y} = -\frac{6}{8}$.`,
      ),
      expr(
        m`If $y^3 = x$, then $\dfrac{dy}{dx} = ?$ (in terms of $y$; type y)`,
        "1/(3y^2)",
        m`$3y^2\frac{dy}{dx} = 1$.`,
        { vars: ["y"], domain: [0.5, 3] },
      ),
      num(
        m`A square's side grows at 3 cm/s. How fast (cm²/s) is its area growing when the side is 5 cm?`,
        30,
        m`$A = s^2$, $\frac{dA}{dt} = 2s\frac{ds}{dt} = 2(5)(3)$.`,
      ),
    ),
    quiz(
      num(
        m`On $xy = 12$, what is $\dfrac{dy}{dx}$ at $(3, 4)$?`,
        -4 / 3,
        m`$y + x y' = 0$, so $y' = -\frac{y}{x} = -\frac43$.`,
      ),
      num(
        m`On $x^2 - y^2 = 9$, what is $\dfrac{dy}{dx}$ at $(5, 4)$?`,
        1.25,
        m`$2x - 2yy' = 0$, so $y' = \frac{x}{y} = \frac54$.`,
      ),
      num(
        m`A sphere's radius grows at 0.5 cm/s. How fast is its volume growing when $r = 2$ cm? (cm³/s, decimal is fine)`,
        8 * Math.PI,
        m`$V = \frac43\pi r^3$, $\frac{dV}{dt} = 4\pi r^2\frac{dr}{dt} = 4\pi(4)(0.5) = 8\pi$.`,
      ),
      num(
        m`A 10 m ladder slides; its foot moves away at 1 m/s. How fast (m/s) is the top moving down when the foot is 6 m out?`,
        0.75,
        m`$x\dot x + y\dot y = 0$ with $x = 6$, $y = 8$: $6 + 8\dot y = 0$, so $\dot y = -0.75$.`,
      ),
      choose(
        m`In a related-rates problem, when should you substitute the numbers for the given moment?`,
        [
          m`before differentiating`,
          m`after differentiating`,
          m`it doesn't matter`,
        ],
        1,
        m`Substituting first freezes quantities that are really changing.`,
      ),
    ),
  ),

  chapterTest(
    "derivative-test",
    "Chapter 2 test",
    m`This test covers the chapter: the derivative as a limit, tangent lines and velocity, differentiability, the power, product and quotient rules, higher derivatives, trigonometric derivatives, the chain rule, implicit differentiation and related rates.

There are no hints. You need 70% to pass, and you can take it again.`,
    num(
      m`From the definition: for $f(x) = 2x^2 - x$, what is $f'(3)$?`,
      11,
      m`$f'(x) = 4x - 1$, so $11$.`,
    ),
    expr(
      m`The tangent line to $y = x^2 + 1$ at $x = 2$, as $y = \ldots$`,
      "4x - 3",
      m`Slope 4 through $(2, 5)$.`,
    ),
    expr(
      m`$\dfrac{d}{dx}\left(\dfrac{4}{x} - 3\sqrt{x}\right) = ?$`,
      "-4/x^2 - 3/(2*sqrt(x))",
      m`$-4x^{-2} - \frac32x^{-1/2}$.`,
      { domain: [0.5, 3] },
    ),
    expr(
      m`$\dfrac{d}{dx}\dfrac{x^2}{x + 1} = ?$`,
      "(x^2 + 2x)/(x + 1)^2",
      m`$\frac{2x(x + 1) - x^2}{(x + 1)^2}$.`,
      { domain: [0, 3] },
    ),
    expr(
      m`$\dfrac{d}{dx}\left(x^2\sin x\right) = ?$`,
      "2x*sin(x) + x^2*cos(x)",
      m`Product rule.`,
    ),
    expr(
      m`$\dfrac{d}{dx}\left(x^3 + 2\right)^4 = ?$`,
      "12x^2*(x^3 + 2)^3",
      m`$4(x^3 + 2)^3\cdot 3x^2$.`,
    ),
    expr(
      m`$\dfrac{d}{dx}\tan(2x) = ?$`,
      "2*sec(2x)^2",
      m`$\sec^2(2x)\cdot 2$.`,
      { domain: [-0.7, 0.7] },
    ),
    num(
      m`$s(t) = 2t^3 - 9t^2 + 12t$. At what time $t > 0$ besides $t = 1$ is the velocity 0?`,
      2,
      m`$v = 6t^2 - 18t + 12 = 6(t - 1)(t - 2)$.`,
    ),
    choose(
      m`Where is $f(x) = |x^2 - 4|$ not differentiable?`,
      [m`$x = \pm 2$`, m`$x = 0$`, m`nowhere`],
      0,
      m`Corners where $x^2 - 4$ changes sign.`,
    ),
    num(
      m`On $x^2 + 3y^2 = 21$, what is $\dfrac{dy}{dx}$ at $(3, 2)$?`,
      -0.5,
      m`$2x + 6yy' = 0$: $y' = -\frac{x}{3y} = -\frac{3}{6}$.`,
    ),
    num(
      m`A circle's area grows at $10$ cm²/s. How fast is its radius growing when $r = 5$ cm? (cm/s, decimal is fine)`,
      1 / Math.PI,
      m`$\frac{dA}{dt} = 2\pi r\frac{dr}{dt}$: $10 = 10\pi\frac{dr}{dt}$.`,
    ),
    num(
      m`$f(x) = \cos(3x)$. What is $f''(0)$?`,
      -9,
      m`$f' = -3\sin 3x$, $f'' = -9\cos 3x$.`,
    ),
  ),
);
