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

/** Chapter 1: the algebra everything else stands on. */
export const CH1 = chapter(
  "fundamentals",
  "Fundamentals",
  "Exponents, factoring, equations, inequalities, and the coordinate plane: the algebra every later chapter leans on.",

  lesson(
    "exponents-radicals",
    "Exponents and radicals",
    "Use the laws of exponents, including negative and fractional powers, and simplify radicals.",
    read(
      "Why exponents have laws",
      m`An exponent is shorthand for repeated multiplication: $a^5$ means five $a$'s multiplied together. Almost every rule about exponents comes from simply **counting factors**.

If you multiply $a^3$ by $a^4$ you have three $a$'s followed by four more, so seven in all: $a^3 \cdot a^4 = a^7$. Dividing cancels factors, so $\dfrac{a^7}{a^3} = a^4$. Raising a power to a power repeats the whole block: $(a^3)^2 = a^3 \cdot a^3 = a^6$.

$$a^m a^n = a^{m+n} \qquad \frac{a^m}{a^n} = a^{m-n} \qquad (a^m)^n = a^{mn} \qquad (ab)^n = a^n b^n \qquad \left(\frac ab\right)^n = \frac{a^n}{b^n}$$

A common slip is to treat a **sum** like a product. $(a + b)^2$ is **not** $a^2 + b^2$; the laws above are only about multiplying and dividing. Try $a = b = 1$: $(1+1)^2 = 4$, but $1^2 + 1^2 = 2$.`,
    ),
    read(
      "Zero and negative exponents",
      m`What should $a^0$ mean? You can't multiply zero copies of $a$ in any literal sense, so we choose the meaning that keeps the laws working. The division law says $\dfrac{a^3}{a^3} = a^{3-3} = a^0$, and the left side is clearly 1. So, for any $a \ne 0$,
$$a^0 = 1.$$

The same reasoning handles negative exponents: $\dfrac{a^2}{a^5} = a^{-3}$, but cancelling factors gives $\dfrac{1}{a^3}$. So
$$a^{-n} = \frac{1}{a^n}.$$

A negative exponent means "the reciprocal", never "a negative number": $2^{-3} = \tfrac18$, which is positive. A handy consequence is that a factor can hop across a fraction bar by flipping the sign of its exponent:
$$\frac{x^{-2}}{y^{-3}} = \frac{y^3}{x^2}.$$

To **simplify** an expression usually means: each base appears once, and no exponent is negative.`,
    ),
    read(
      "Radicals and fractional exponents",
      m`The **$n$th root** $\sqrt[n]{a}$ is the number whose $n$th power is $a$: $\sqrt[3]{8} = 2$ because $2^3 = 8$. For even $n$, the root of a negative number isn't a real number, and $\sqrt{a}$ always means the **non-negative** root: $\sqrt{9} = 3$, not $-3$. That's why $\sqrt{x^2} = |x|$.

Roots fit the exponent laws if we define
$$a^{1/n} = \sqrt[n]{a}, \qquad a^{m/n} = \left(\sqrt[n]{a}\right)^m = \sqrt[n]{a^m}.$$
Check: $(a^{1/2})^2 = a^{1} = a$, which is exactly what a square root should do.

For a power like $8^{2/3}$, take the root **first**, while the numbers are small: $\sqrt[3]{8} = 2$, then $2^2 = 4$.

Two radical skills come up constantly:
- **Simplifying**: pull out perfect powers, using $\sqrt{ab} = \sqrt a\sqrt b$. So $\sqrt{72} = \sqrt{36 \cdot 2} = 6\sqrt2$.
- **Rationalizing a denominator**: multiply top and bottom by what clears the root. $\dfrac{5}{\sqrt 3} = \dfrac{5\sqrt3}{3}$. For a sum like $\sqrt5 - 1$, use its **conjugate** $\sqrt5 + 1$, since $(\sqrt5 - 1)(\sqrt5 + 1) = 5 - 1 = 4$.`,
    ),
    example(
      "Simplifying with the laws",
      m`Simplify $\dfrac{(2x^3y^{-2})^3}{4x^{-1}y}$ so that no exponent is negative.`,
      m`Power of a product: $(2x^3y^{-2})^3 = 8x^9y^{-6}$.`,
      m`Divide, subtracting exponents: $\dfrac{8x^9y^{-6}}{4x^{-1}y} = 2x^{9-(-1)}y^{-6-1} = 2x^{10}y^{-7}$.`,
      m`Move $y^{-7}$ below the bar: $\dfrac{2x^{10}}{y^{7}}$.`,
    ),
    example(
      "A fractional power",
      m`Evaluate $16^{-3/4}$.`,
      m`The minus sign means reciprocal: $16^{-3/4} = \dfrac{1}{16^{3/4}}$.`,
      m`Root first: $\sqrt[4]{16} = 2$, then cube it: $2^3 = 8$.`,
      m`So $16^{-3/4} = \dfrac18$.`,
    ),
    practice(
      num(m`Evaluate $27^{2/3}$.`, 9, m`$\sqrt[3]{27} = 3$, and $3^2 = 9$.`),
      num(
        m`Evaluate $\left(\tfrac{1}{2}\right)^{-3}$.`,
        8,
        m`The reciprocal of $\tfrac12$ is 2, so $\left(\tfrac12\right)^{-3} = 2^3 = 8$.`,
      ),
      expr(
        m`Simplify $(x^2)^3 \cdot x^{-4}$.`,
        "x^2",
        m`$(x^2)^3 = x^6$, and $x^6 \cdot x^{-4} = x^2$.`,
        { domain: [0.5, 3] },
      ),
      choose(
        m`Which equals $\sqrt{50}$?`,
        [m`$25\sqrt2$`, m`$5\sqrt2$`, m`$2\sqrt5$`, m`$10\sqrt5$`],
        1,
        m`$50 = 25 \cdot 2$, so $\sqrt{50} = 5\sqrt2$.`,
      ),
    ),
    quiz(
      num(m`$4^{-1/2} = ?$`, 0.5, m`$\dfrac{1}{\sqrt4} = \dfrac12$.`),
      num(m`$3^4 \cdot 3^{-2} = ?$`, 9, m`$3^{4-2} = 3^2 = 9$.`),
      expr(
        m`Simplify $x^{1/2} \cdot x^{3/2}$.`,
        "x^2",
        m`Add the exponents: $\tfrac12 + \tfrac32 = 2$.`,
        { domain: [0.5, 4] },
      ),
      choose(
        m`Rationalize $\dfrac{1}{\sqrt5 - 1}$.`,
        [
          m`$\dfrac{\sqrt5 + 1}{4}$`,
          m`$\dfrac{\sqrt5 - 1}{4}$`,
          m`$\dfrac{\sqrt5+1}{6}$`,
          m`$\sqrt5 + 1$`,
        ],
        0,
        m`Multiply by the conjugate: $\dfrac{\sqrt5+1}{(\sqrt5)^2 - 1} = \dfrac{\sqrt5+1}{4}$.`,
      ),
      choose(
        m`Is $(a + b)^2 = a^2 + b^2$ for all numbers $a$ and $b$?`,
        [m`Yes`, m`No`],
        1,
        m`$(a+b)^2 = a^2 + 2ab + b^2$. The exponent laws are about products, not sums.`,
      ),
    ),
  ),

  lesson(
    "algebraic-expressions",
    "Algebraic and rational expressions",
    "Expand and factor polynomials, and simplify, combine and divide rational expressions.",
    read(
      "Expanding",
      m`A **polynomial** is a sum of terms like $3x^4$, $-x$ and $7$: a number times a whole-number power of $x$. Its **degree** is the highest power.

To multiply polynomials, multiply **every term by every term** and collect like terms. That's all the distributive law says. For two binomials it's the familiar four products:
$$(x + 3)(2x - 5) = 2x^2 - 5x + 6x - 15 = 2x^2 + x - 15.$$

A few products come up so often that they're worth knowing on sight:
$$(A+B)^2 = A^2 + 2AB + B^2 \qquad (A - B)^2 = A^2 - 2AB + B^2 \qquad (A+B)(A-B) = A^2 - B^2$$
$$(A+B)^3 = A^3 + 3A^2B + 3AB^2 + B^3$$
Here $A$ and $B$ can be anything: $(2x - y^2)^2 = 4x^2 - 4xy^2 + y^4$.`,
    ),
    read(
      "Factoring",
      m`**Factoring** runs expansion backwards, and it is the single most useful algebra skill in this course: it is how you solve equations, simplify fractions and find where graphs cross the axis. Work through these in order:

1. **Common factor.** Always first. $6x^3 - 9x^2 = 3x^2(2x - 3)$.
2. **Special forms.** A difference of squares $A^2 - B^2 = (A-B)(A+B)$; a perfect square $A^2 \pm 2AB + B^2 = (A \pm B)^2$; sums and differences of cubes:
$$A^3 + B^3 = (A + B)(A^2 - AB + B^2) \qquad A^3 - B^3 = (A - B)(A^2 + AB + B^2).$$
A **sum** of squares $A^2 + B^2$ does not factor with real numbers.
3. **Trinomials** $ax^2 + bx + c$. When $a = 1$, look for two numbers that multiply to $c$ and add to $b$: $x^2 - x - 12 = (x - 4)(x + 3)$. When $a \ne 1$, look for two numbers that multiply to $ac$ and add to $b$, split the middle term with them, and group.
4. **Grouping.** With four terms, factor pairs: $x^3 + 2x^2 - 9x - 18 = x^2(x + 2) - 9(x + 2) = (x^2 - 9)(x+2) = (x-3)(x+3)(x+2)$.

Then look at each factor again: you've finished only when nothing more comes out.`,
    ),
    read(
      "Rational expressions",
      m`A **rational expression** is a fraction of polynomials, like $\dfrac{x^2 - 9}{x^2 + x - 6}$. It follows the rules of ordinary fractions, and its **domain** leaves out any $x$ that makes the bottom zero.

- **Simplify** by factoring top and bottom and cancelling common **factors**: $\dfrac{(x-3)(x+3)}{(x+3)(x-2)} = \dfrac{x-3}{x-2}$ (for $x \ne -3$). You may cancel only factors, never terms: $\dfrac{x + 3}{x}$ is not $3$.
- **Multiply** across; **divide** by multiplying by the reciprocal. Factor first and cancel before multiplying out.
- **Add or subtract** over a common denominator, ideally the **least** common one (LCD): factor each denominator and take every factor the highest number of times it appears.
$$\frac{1}{x-1} + \frac{2}{x+1} = \frac{(x+1) + 2(x-1)}{(x-1)(x+1)} = \frac{3x - 1}{(x-1)(x+1)}.$$
- A **compound fraction** (fractions inside a fraction) is simplified by multiplying its top and bottom by the LCD of all the little fractions inside.`,
    ),
    example(
      "Factor with $a \\ne 1$",
      m`Factor $2x^2 - 7x - 4$.`,
      m`$ac = -8$. Two numbers that multiply to $-8$ and add to $-7$: $-8$ and $1$.`,
      m`Split the middle: $2x^2 - 8x + x - 4$.`,
      m`Group: $2x(x - 4) + 1(x - 4) = (2x + 1)(x - 4)$.`,
      m`Check by expanding: $2x^2 - 8x + x - 4$. ✓`,
    ),
    example(
      "A compound fraction",
      m`Simplify $\dfrac{1 + \frac1x}{1 - \frac{1}{x^2}}$.`,
      m`The LCD of the inner fractions is $x^2$. Multiply top and bottom by it: $\dfrac{x^2 + x}{x^2 - 1}$.`,
      m`Factor: $\dfrac{x(x + 1)}{(x-1)(x+1)}$.`,
      m`Cancel $x + 1$: $\dfrac{x}{x - 1}$.`,
    ),
    practice(
      expr(m`Expand $(x + 3)^2$.`, "x^2 + 6x + 9", m`$x^2 + 2(3)x + 9$.`),
      choose(
        m`Factor $x^3 - 8$.`,
        [
          m`$(x - 2)^3$`,
          m`$(x - 2)(x^2 + 2x + 4)$`,
          m`$(x-2)(x^2 - 2x + 4)$`,
          m`$(x + 2)(x^2 - 2x + 4)$`,
        ],
        1,
        m`Difference of cubes with $A = x$, $B = 2$: $(x - 2)(x^2 + 2x + 4)$.`,
      ),
      expr(
        m`Simplify $\dfrac{x^2 - 9}{x^2 + x - 6}$.`,
        "(x-3)/(x-2)",
        m`$\dfrac{(x-3)(x+3)}{(x+3)(x-2)} = \dfrac{x-3}{x-2}$.`,
        { domain: [2.5, 6] },
      ),
      expr(
        m`Write $\dfrac1x + \dfrac{1}{x+1}$ as one fraction.`,
        "(2x+1)/(x(x+1))",
        m`$\dfrac{(x + 1) + x}{x(x+1)} = \dfrac{2x+1}{x(x+1)}$.`,
        { domain: [1, 5] },
      ),
    ),
    quiz(
      choose(
        m`Factor $x^2 - 5x + 6$.`,
        [
          m`$(x - 2)(x - 3)$`,
          m`$(x + 2)(x + 3)$`,
          m`$(x - 1)(x - 6)$`,
          m`$(x - 6)(x + 1)$`,
        ],
        0,
        m`$-2$ and $-3$ multiply to $6$ and add to $-5$.`,
      ),
      expr(m`Expand $(x + 2)(x - 2)$.`, "x^2 - 4", m`A difference of squares.`),
      expr(
        m`Simplify $\dfrac{x^2 - 1}{x - 1}$.`,
        "x + 1",
        m`$\dfrac{(x-1)(x+1)}{x-1} = x + 1$ (for $x \ne 1$).`,
        { domain: [1.5, 5] },
      ),
      choose(
        m`Which does **not** factor using real numbers?`,
        [m`$x^2 - 16$`, m`$x^2 + 16$`, m`$x^3 + 8$`, m`$x^2 - 8x + 16$`],
        1,
        m`A sum of squares has no real factors. ($x^3 + 8$ is a sum of **cubes**, which does.)`,
      ),
      num(
        m`Find $(a + b)^2 - (a - b)^2$ when $a = 3$ and $b = 2$.`,
        24,
        m`It simplifies to $4ab = 24$. (Or directly: $25 - 1$.)`,
      ),
    ),
  ),

  lesson(
    "equations",
    "Solving equations",
    "Solve linear and quadratic equations by the best method, and handle fractions, radicals and absolute values.",
    read(
      "What solving means",
      m`An **equation** says two expressions are equal; a **solution** is a value of the variable that makes it true. Solving means turning the equation into simpler **equivalent** ones (with the same solutions) until the answer is obvious.

The moves that keep an equation equivalent are: add or subtract the same thing on both sides, and multiply or divide both sides by the same **non-zero** number. A **linear** equation, where $x$ appears only to the first power, always yields to these moves:
$$5x - 7 = 2x + 8 \;\Rightarrow\; 3x = 15 \;\Rightarrow\; x = 5.$$

Equations with letters standing for constants work exactly the same way. To solve $A = P(1 + rt)$ for $r$: divide by $P$, subtract 1, divide by $t$, giving $r = \dfrac{A/P - 1}{t}$.

Two operations are **not** safe in general, and they're where wrong answers come from: multiplying by an expression that might be zero, and squaring both sides. Both can create **extraneous** solutions, so when you use them, check every answer in the original equation.`,
    ),
    read(
      "Quadratic equations: three methods",
      m`A **quadratic** equation is $ax^2 + bx + c = 0$ with $a \ne 0$. Get everything on one side first.

**Factoring** is fastest when it works, thanks to the **zero-product property**: if $AB = 0$, then $A = 0$ or $B = 0$. So $x^2 - 5x - 14 = 0$ becomes $(x - 7)(x + 2) = 0$ and $x = 7$ or $x = -2$. Never divide by $x$ to "simplify": in $x^2 = 3x$ that loses the solution $x = 0$.

**Completing the square** works every time. Make the $x^2$ coefficient 1, move the constant over, and add $\left(\tfrac b2\right)^2$ to both sides:
$$x^2 + 6x = 7 \;\Rightarrow\; x^2 + 6x + 9 = 16 \;\Rightarrow\; (x+3)^2 = 16 \;\Rightarrow\; x = -3 \pm 4.$$

Doing that once with letters gives the **quadratic formula**:
$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}.$$
The **discriminant** $D = b^2 - 4ac$ tells you what to expect before you start: $D > 0$ gives two real solutions, $D = 0$ one, and $D < 0$ none (the solutions are complex: chapter 3 will meet them).`,
    ),
    read(
      "Other kinds of equation",
      m`Many equations become linear or quadratic after one clever step.

- **Fractions.** Multiply through by the LCD to clear them, then **check**: a solution that makes a denominator zero must be thrown out.
- **Radicals.** Isolate the radical, then square both sides. Squaring can create false solutions (from $-3 = 3$ you'd get $9 = 9$), so check each one.
- **Quadratic type.** $x^4 - 5x^2 + 4 = 0$ is a quadratic in $u = x^2$: $u^2 - 5u + 4 = 0$, so $u = 1$ or $4$, and $x = \pm1, \pm2$. Fractional powers work the same way: $x^{2/3} - x^{1/3} - 2 = 0$ uses $u = x^{1/3}$.
- **Absolute value.** $|E| = k$ (with $k \ge 0$) splits into two equations, $E = k$ or $E = -k$, because both are $k$ units from zero.`,
    ),
    graph(
      "How many solutions?",
      m`The solutions of $x^2 + 2x + c = 0$ are where the parabola $y = x^2 + 2x + c$ meets the $x$-axis. Its discriminant is $4 - 4c$.`,
      {
        fns: [{ expr: "x^2 + 2x + c" }],
        params: [{ name: "c", value: -3, min: -6, max: 4 }],
        x: [-6, 4],
        y: [-8, 10],
      },
      m`Slide $c$ to 1: the parabola just touches the axis, the discriminant is 0, and there is one solution, $x = -1$. Above $c = 1$ there are none.`,
    ),
    example(
      "A radical equation",
      m`Solve $\sqrt{x + 7} = x - 5$.`,
      m`Square both sides: $x + 7 = x^2 - 10x + 25$.`,
      m`Rearrange: $x^2 - 11x + 18 = 0$, so $(x - 9)(x - 2) = 0$ and $x = 9$ or $x = 2$.`,
      m`Check: $x = 9$ gives $\sqrt{16} = 4$ and $9 - 5 = 4$. ✓ $\;x = 2$ gives $\sqrt9 = 3$ but $2 - 5 = -3$. ✗`,
      m`So the only solution is $x = 9$; $x = 2$ was created by squaring.`,
    ),
    practice(
      num(m`Solve $3x - 7 = 11$.`, 6, m`$3x = 18$, so $x = 6$.`),
      num(
        m`What is the larger solution of $x^2 - 5x - 14 = 0$?`,
        7,
        m`$(x - 7)(x + 2) = 0$: $x = 7$ or $x = -2$.`,
      ),
      num(
        m`Solve $2x^2 + 3x - 1 = 0$. Give the positive solution to 3 decimal places.`,
        (-3 + Math.sqrt(17)) / 4,
        m`$x = \dfrac{-3 \pm \sqrt{9 + 8}}{4} = \dfrac{-3 \pm \sqrt{17}}{4}$; the positive one is about $0.281$.`,
        { tol: 0.002 },
      ),
      choose(
        m`How many real solutions does $x^2 + 2x + 5 = 0$ have?`,
        [m`Two`, m`One`, m`None`],
        2,
        m`$D = 4 - 20 = -16 < 0$.`,
      ),
    ),
    quiz(
      choose(
        m`Solve $|2x - 3| = 7$.`,
        [
          m`$x = 5$ only`,
          m`$x = 5$ or $x = -2$`,
          m`$x = -5$ or $x = 2$`,
          m`$x = 2$ only`,
        ],
        1,
        m`$2x - 3 = 7$ gives $5$; $2x - 3 = -7$ gives $-2$.`,
      ),
      num(
        m`Solve $\dfrac{x}{x - 2} = 3$.`,
        3,
        m`Multiply by $x - 2$: $x = 3x - 6$, so $x = 3$ (which doesn't make the bottom zero).`,
      ),
      num(
        m`Completing the square turns $x^2 + 8x = 9$ into $(x + 4)^2 = k$. What is $k$?`,
        25,
        m`Add $\left(\tfrac82\right)^2 = 16$ to both sides: $9 + 16 = 25$.`,
      ),
      num(
        m`What is the discriminant of $3x^2 - 4x + 2 = 0$?`,
        -8,
        m`$16 - 24 = -8$.`,
      ),
      num(
        m`Solve $x^4 - 13x^2 + 36 = 0$. What is the largest solution?`,
        3,
        m`With $u = x^2$: $(u - 4)(u - 9) = 0$, so $x = \pm2, \pm3$.`,
      ),
    ),
  ),

  lesson(
    "inequalities",
    "Inequalities",
    "Solve linear, nonlinear and absolute-value inequalities and write the answers in interval notation.",
    read(
      "Rules for inequalities",
      m`An inequality like $3x - 2 < 7$ usually has a whole **interval** of solutions, so answers are written in **interval notation**:
- $(a, b)$ means $a < x < b$ (round brackets leave the endpoint out);
- $[a, b]$ means $a \le x \le b$ (square brackets include it);
- $(a, \infty)$ means $x > a$. Infinity always gets a round bracket, since it isn't a number you can reach.

Solving works like equations, with one crucial exception: **multiplying or dividing by a negative number reverses the inequality.** It's easy to see why: $2 < 5$, but $-2 > -5$.
$$4 - 3x \ge 10 \;\Rightarrow\; -3x \ge 6 \;\Rightarrow\; x \le -2.$$

A **double inequality** like $-1 < 2x + 3 \le 9$ is solved by doing the same thing to all three parts: subtract 3 to get $-4 < 2x \le 6$, then halve: $-2 < x \le 3$, or $(-2, 3]$.`,
    ),
    read(
      "Nonlinear inequalities: sign charts",
      m`For something like $x^2 - x - 6 \le 0$ you can't just isolate $x$. Instead:

1. Move everything to one side, so you are comparing with 0.
2. **Factor**: $(x - 3)(x + 2) \le 0$.
3. Find the **cut points** where a factor is zero: $x = -2$ and $x = 3$. They split the line into intervals, and on each one every factor keeps the same sign.
4. Test one number in each interval (or reason about the signs of the factors):
   - $x < -2$: both factors negative, product **positive**;
   - $-2 < x < 3$: one negative, one positive, product **negative**;
   - $x > 3$: both positive, product **positive**.
5. Read off the intervals you want, deciding about the endpoints: here $\le$ includes them, giving $[-2, 3]$.

Rational inequalities work the same way, with the zeros of the denominator also as cut points, but **never included** (the expression doesn't exist there). Don't multiply through by a denominator: you don't know whether it's positive or negative.`,
    ),
    read(
      "Absolute value inequalities",
      m`$|x - c|$ is the **distance** between $x$ and $c$ on the number line, and thinking in distances makes these easy:
- $|x - c| < k$: within $k$ of $c$, so $c - k < x < c + k$. One interval.
- $|x - c| > k$: more than $k$ away, so $x < c - k$ or $x > c + k$. Two pieces, joined with $\cup$.

For example, $|x - 4| < 3$ means $x$ is less than 3 away from 4: the interval $(1, 7)$. And $|2x + 1| \ge 5$ means $2x + 1 \ge 5$ or $2x + 1 \le -5$, so $x \ge 2$ or $x \le -3$: $(-\infty, -3] \cup [2, \infty)$.`,
    ),
    graph(
      "Reading a solution off a graph",
      m`$x^2 - x - 6 \le 0$ asks where the parabola $y = x^2 - x - 6$ is on or below the $x$-axis. Move the line $y = k$ to see the solutions of $x^2 - x - 6 \le k$ instead.`,
      {
        fns: [{ expr: "x^2 - x - 6" }, { expr: "k", color: "#b9b5ab" }],
        params: [{ name: "k", value: 0, min: -6, max: 6 }],
        x: [-5, 6],
        y: [-8, 10],
        points: [
          { x: -2, y: 0, label: "−2" },
          { x: 3, y: 0, label: "3" },
        ],
      },
    ),
    example(
      "A rational inequality",
      m`Solve $\dfrac{x + 1}{x - 2} \ge 0$.`,
      m`Cut points: $x = -1$ (top is zero) and $x = 2$ (bottom is zero).`,
      m`Signs: for $x < -1$ both are negative, so the fraction is positive; between $-1$ and $2$ it's negative; for $x > 2$ it's positive.`,
      m`We want $\ge 0$: include $x = -1$ (the fraction is 0 there) but not $x = 2$ (undefined).`,
      m`Answer: $(-\infty, -1] \cup (2, \infty)$.`,
    ),
    practice(
      choose(
        m`Solve $2x + 3 < 7$.`,
        [
          m`$(-\infty, 2)$`,
          m`$(2, \infty)$`,
          m`$(-\infty, 5)$`,
          m`$(-\infty, 2]$`,
        ],
        0,
        m`$2x < 4$, so $x < 2$.`,
      ),
      choose(
        m`Solve $x^2 - x - 6 \le 0$.`,
        [
          m`$[-2, 3]$`,
          m`$(-2, 3)$`,
          m`$(-\infty, -2] \cup [3, \infty)$`,
          m`$[-3, 2]$`,
        ],
        0,
        m`$(x-3)(x+2) \le 0$ between the roots, endpoints included.`,
      ),
      choose(
        m`Solve $|x - 4| < 3$.`,
        [
          m`$(1, 7)$`,
          m`$(-7, -1)$`,
          m`$(-\infty, 1) \cup (7, \infty)$`,
          m`$[1, 7]$`,
        ],
        0,
        m`Within 3 of 4.`,
      ),
      num(
        m`What is the smallest integer $x$ with $5 - 2x < -8$?`,
        7,
        m`$-2x < -13$; dividing by $-2$ flips it: $x > 6.5$. The smallest integer is 7.`,
      ),
    ),
    quiz(
      choose(
        m`Solve $-3x \ge 12$.`,
        [m`$x \ge -4$`, m`$x \le -4$`, m`$x \ge 4$`, m`$x \le 4$`],
        1,
        m`Dividing by $-3$ flips the sign: $x \le -4$.`,
      ),
      choose(
        m`Solve $1 \le 2x - 1 < 5$.`,
        [m`$[1, 3)$`, m`$(1, 3]$`, m`$[0, 2)$`, m`$[1, 3]$`],
        0,
        m`Add 1: $2 \le 2x < 6$; halve: $1 \le x < 3$.`,
      ),
      choose(
        m`Solve $|x + 2| \ge 1$.`,
        [
          m`$[-3, -1]$`,
          m`$(-\infty, -3] \cup [-1, \infty)$`,
          m`$(-3, -1)$`,
          m`$(-\infty, 1]$`,
        ],
        1,
        m`At least 1 away from $-2$.`,
      ),
      choose(
        m`Solve $x^2 > 9$.`,
        [
          m`$x > 3$`,
          m`$(-3, 3)$`,
          m`$(-\infty, -3) \cup (3, \infty)$`,
          m`$x > \pm 3$`,
        ],
        2,
        m`$(x-3)(x+3) > 0$ outside the roots. (Taking square roots would lose $x < -3$.)`,
      ),
      choose(
        m`In a sign chart for $\dfrac{x}{x+5} < 0$, which cut point can never be included in the answer?`,
        [m`$x = 0$`, m`$x = -5$`, m`Both`, m`Neither`],
        1,
        m`$x = -5$ makes the denominator zero. ($x = 0$ isn't included here either, but only because the inequality is strict.)`,
      ),
    ),
  ),

  lesson(
    "lines",
    "The coordinate plane, circles and lines",
    "Use distance and midpoints, write and read equations of circles and lines, and spot parallel and perpendicular lines.",
    read(
      "Distance, midpoint and graphs",
      m`Every point in the plane is an ordered pair $(x, y)$. The distance between two points comes from Pythagoras: the horizontal gap and vertical gap are the legs of a right triangle.
$$d = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2} \qquad \text{midpoint} = \left(\frac{x_1 + x_2}{2}, \frac{y_1 + y_2}{2}\right)$$

The **graph** of an equation in $x$ and $y$ is every point that makes it true. Three things are quick to find and tell you a lot:
- **$x$-intercepts**: set $y = 0$ and solve. **$y$-intercepts**: set $x = 0$.
- **Symmetry**: about the $y$-axis if replacing $x$ by $-x$ gives the same equation (like $y = x^2$); about the $x$-axis if replacing $y$ by $-y$ does; about the origin if replacing both does (like $y = x^3$).`,
    ),
    read(
      "Circles",
      m`A circle is every point at distance $r$ from a centre $(h, k)$. Writing that with the distance formula and squaring gives its **standard form**:
$$(x - h)^2 + (y - k)^2 = r^2.$$
Watch the signs: $(x + 2)^2 + (y - 5)^2 = 9$ has centre $(-2, 5)$ and radius 3.

Often the equation arrives expanded, like $x^2 + y^2 - 6x + 4y - 12 = 0$. **Complete the square** in $x$ and in $y$ to recover the standard form: group $(x^2 - 6x) + (y^2 + 4y) = 12$, add 9 and 4 to both sides, and get $(x - 3)^2 + (y + 2)^2 = 25$: centre $(3, -2)$, radius 5.`,
    ),
    read(
      "Lines",
      m`The **slope** of a line through $(x_1, y_1)$ and $(x_2, y_2)$ is
$$m = \frac{\text{rise}}{\text{run}} = \frac{y_2 - y_1}{x_2 - x_1}:$$
how much $y$ changes for each step of 1 in $x$. Positive slopes rise to the right, negative ones fall, horizontal lines have slope 0, and vertical lines ($x = a$) have no slope at all.

Three ways to write a line, each handy in a different situation:
- **Point-slope**: $y - y_1 = m(x - x_1)$, when you know a point and the slope.
- **Slope-intercept**: $y = mx + b$, where $b$ is the $y$-intercept: best for graphing.
- **General**: $Ax + By + C = 0$, which also covers vertical lines.

Two non-vertical lines are **parallel** when their slopes are equal, and **perpendicular** when their slopes multiply to $-1$: each is the **negative reciprocal** of the other. A line with slope $\tfrac23$ is perpendicular to one with slope $-\tfrac32$.`,
    ),
    graph(
      "Slope and intercept",
      m`$y = mx + b$. Change the slope and intercept and watch how the line turns and slides. The grey line has the negative reciprocal slope through the same intercept.`,
      {
        fns: [{ expr: "m*x + b" }, { expr: "-x/m + b", color: "#b9b5ab" }],
        params: [
          { name: "m", value: 0.5, min: 0.25, max: 3 },
          { name: "b", value: 1, min: -4, max: 4 },
        ],
        x: [-8, 8],
        y: [-5, 5],
      },
      m`The graph's $x$ range is wider than its $y$ range, so right angles look a little stretched. The product of the slopes is still exactly $-1$.`,
    ),
    example(
      "A line through two points",
      m`Find the line through $(1, 3)$ and $(4, -3)$ in slope-intercept form.`,
      m`Slope: $m = \dfrac{-3 - 3}{4 - 1} = -2$.`,
      m`Point-slope with $(1, 3)$: $y - 3 = -2(x - 1)$.`,
      m`Simplify: $y = -2x + 5$. Check with $(4, -3)$: $-8 + 5 = -3$. ✓`,
    ),
    practice(
      num(
        m`How far apart are $(1, 2)$ and $(4, 6)$?`,
        5,
        m`$\sqrt{3^2 + 4^2} = 5$.`,
      ),
      num(
        m`What is the radius of $x^2 + y^2 - 6x + 4y - 12 = 0$?`,
        5,
        m`It becomes $(x - 3)^2 + (y + 2)^2 = 25$.`,
      ),
      expr(
        m`Write the line through $(1, 3)$ with slope 2 as $y = \ldots$`,
        "2x + 1",
        m`$y - 3 = 2(x - 1)$, so $y = 2x + 1$.`,
      ),
      num(
        m`What is the slope of a line perpendicular to $y = 3x + 1$?`,
        -1 / 3,
        m`The negative reciprocal of 3 is $-\tfrac13$.`,
        { tol: 0.002 },
      ),
    ),
    quiz(
      choose(
        m`The midpoint of $(-2, 5)$ and $(6, 1)$ is…`,
        [m`$(2, 3)$`, m`$(4, 6)$`, m`$(4, -4)$`, m`$(2, 2)$`],
        0,
        m`$\left(\tfrac{-2 + 6}{2}, \tfrac{5 + 1}{2}\right) = (2, 3)$.`,
      ),
      choose(
        m`What is the centre of $(x + 1)^2 + (y - 4)^2 = 16$?`,
        [m`$(1, -4)$`, m`$(-1, 4)$`, m`$(1, 4)$`, m`$(-1, -4)$`],
        1,
        m`$x + 1 = x - (-1)$, so $h = -1$; $k = 4$.`,
      ),
      expr(
        m`Write the line parallel to $y = -x + 7$ through $(2, 0)$ as $y = \ldots$`,
        "-x + 2",
        m`Same slope, $-1$: $y = -(x - 2) = -x + 2$.`,
      ),
      num(
        m`What is the $x$-intercept of $2x - 3y = 12$?`,
        6,
        m`Set $y = 0$: $2x = 12$.`,
      ),
      choose(
        m`Which graph is symmetric about the origin?`,
        [m`$y = x^2 + 1$`, m`$y = x^3 - x$`, m`$y = |x|$`, m`$x = y^2$`],
        1,
        m`Replacing $x, y$ by $-x, -y$: $-y = -x^3 + x$, which is the same equation.`,
      ),
    ),
  ),

  chapterTest(
    "test-fundamentals",
    "Chapter 1 test",
    m`Ten questions on chapter 1: exponents and radicals, factoring and rational expressions, equations, inequalities, and circles and lines.

There are no hints and no AI help in a test. Have paper handy, answer every question, then check them all at once. You need 70% to pass, and you can take it again as often as you like.`,
    num(m`Evaluate $32^{3/5}$.`, 8, m`$\sqrt[5]{32} = 2$, and $2^3 = 8$.`),
    expr(
      m`Simplify $\dfrac{x^5 \cdot x^{-2}}{x^{-1}}$.`,
      "x^4",
      m`$x^{5 - 2 - (-1)} = x^4$.`,
      { domain: [0.5, 3] },
    ),
    choose(
      m`Factor $4x^2 - 25$.`,
      [
        m`$(2x - 5)^2$`,
        m`$(2x - 5)(2x + 5)$`,
        m`$(4x - 5)(x + 5)$`,
        m`It doesn't factor.`,
      ],
      1,
      m`A difference of squares: $(2x)^2 - 5^2$.`,
    ),
    expr(
      m`Simplify $\dfrac{x^2 + 3x}{x^2 - 9}$.`,
      "x/(x-3)",
      m`$\dfrac{x(x+3)}{(x-3)(x+3)} = \dfrac{x}{x-3}$.`,
      { domain: [3.5, 7] },
    ),
    num(
      m`What is the smaller solution of $2x^2 - x - 6 = 0$?`,
      -1.5,
      m`$(2x + 3)(x - 2) = 0$: $x = -\tfrac32$ or $2$.`,
    ),
    num(
      m`Solve $\sqrt{2x + 3} = x$.`,
      3,
      m`$2x + 3 = x^2$ gives $x = 3$ or $x = -1$; $-1$ fails the check (a root can't be negative).`,
    ),
    choose(
      m`Solve $(x - 1)(x + 4) > 0$.`,
      [
        m`$(-4, 1)$`,
        m`$(-\infty, -4) \cup (1, \infty)$`,
        m`$(1, \infty)$`,
        m`$(-\infty, -1) \cup (4, \infty)$`,
      ],
      1,
      m`Positive outside the roots $-4$ and $1$.`,
    ),
    choose(
      m`Solve $|3x - 6| \le 9$.`,
      [
        m`$[-1, 5]$`,
        m`$[1, 5]$`,
        m`$(-\infty, -1] \cup [5, \infty)$`,
        m`$[-5, 1]$`,
      ],
      0,
      m`$-9 \le 3x - 6 \le 9$, so $-3 \le 3x \le 15$.`,
    ),
    num(
      m`The circle $x^2 + y^2 + 10x = 0$ has what radius?`,
      5,
      m`$(x + 5)^2 + y^2 = 25$.`,
    ),
    expr(
      m`Write the line perpendicular to $y = 2x - 1$ through $(0, 3)$ as $y = \ldots$`,
      "-x/2 + 3",
      m`Slope $-\tfrac12$, intercept 3.`,
    ),
  ),
);
