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
  written,
} from "../../types";

const m = String.raw;

/** Chapter 11: sequences, series, induction and the binomial theorem. */
export const CH11 = chapter(
  "sequences",
  "Sequences and series",
  "Lists of numbers that follow a rule, adding them up with sigma notation, arithmetic and geometric series, induction, and the binomial theorem.",

  lesson(
    "sequences",
    "Sequences and summation notation",
    "Find terms of sequences given by a formula or recursively, and work with sigma notation.",
    read(
      "What a sequence is",
      m`A **sequence** is a list of numbers in a definite order:
$$a_1, a_2, a_3, \dots, a_n, \dots$$
$a_n$ is the **$n$th term**. Formally, a sequence is a function whose domain is the positive integers, so we can describe it by a formula for $a_n$:
- $a_n = \dfrac{n}{n + 1}$ gives $\tfrac12, \tfrac23, \tfrac34, \tfrac45, \dots$, creeping up towards 1;
- $a_n = (-1)^n n^2$ gives $-1, 4, -9, 16, \dots$; the factor $(-1)^n$ makes the signs alternate.

Going backwards, from a list to a formula, means spotting the pattern: $2, 4, 8, 16, \dots$ is $a_n = 2^n$, and $1, 3, 5, 7, \dots$ is $a_n = 2n - 1$. (A few terms never determine a sequence for certain, but the simplest pattern is usually the intended one.)

Plotting a sequence gives isolated dots at $n = 1, 2, 3, \dots$, not a continuous curve.`,
    ),
    read(
      "Recursive sequences",
      m`Some sequences are defined by how each term comes from earlier ones. A **recursive** definition gives the first term(s) and a rule:
$$a_1 = 3, \qquad a_n = 2a_{n-1} + 1$$
gives $3, 7, 15, 31, \dots$ To find $a_{10}$ you have to work through all the terms before it, which is the drawback of recursion. (Here, if you notice the pattern $a_n = 2^{n+1} - 1$, you can skip straight there.)

The most famous recursive sequence is **Fibonacci's**:
$$F_1 = 1, \quad F_2 = 1, \quad F_n = F_{n-1} + F_{n-2}:$$
$1, 1, 2, 3, 5, 8, 13, 21, \dots$, each term the sum of the two before. It turns up in the spirals of sunflower seeds and pine cones, and the ratio of consecutive terms approaches the golden ratio $\tfrac{1 + \sqrt5}{2} \approx 1.618$.`,
    ),
    read(
      "Sigma notation",
      m`Adding the terms of a sequence is so common it has its own notation. The Greek capital sigma means "sum":
$$\sum_{k=1}^{n} a_k = a_1 + a_2 + \dots + a_n.$$
$k$ is the **index of summation**; it runs from the number below to the number above. So
$$\sum_{k=1}^{4} k^2 = 1 + 4 + 9 + 16 = 30, \qquad \sum_{k=3}^{5}(2k - 1) = 5 + 7 + 9 = 21.$$
The name of the index doesn't matter: $\sum_{i=1}^4 i^2$ is the same 30.

Sums obey simple rules: you can split a sum, $\sum(a_k + b_k) = \sum a_k + \sum b_k$, and pull out a constant, $\sum ca_k = c\sum a_k$. And there are formulas for the basic ones:
$$\sum_{k=1}^n 1 = n, \qquad \sum_{k=1}^n k = \frac{n(n + 1)}{2}, \qquad \sum_{k=1}^n k^2 = \frac{n(n+1)(2n+1)}{6}.$$

A sum of the terms of a sequence is called a **series**; the sum of the first $n$ terms is the **$n$th partial sum** $S_n$.`,
    ),
    example(
      "A sum with the formulas",
      m`Find $\displaystyle\sum_{k=1}^{20}(3k + 2)$.`,
      m`Split: $3\sum_{k=1}^{20}k + \sum_{k=1}^{20}2$.`,
      m`$= 3 \cdot \dfrac{20 \cdot 21}{2} + 2 \cdot 20 = 630 + 40 = 670$.`,
    ),
    practice(
      num(
        m`For $a_n = \dfrac{n^2}{n + 1}$, what is $a_4$?`,
        3.2,
        m`$\tfrac{16}{5}$.`,
      ),
      num(
        m`$a_1 = 2$, $a_n = 3a_{n-1} - 1$. What is $a_4$?`,
        41,
        m`$2, 5, 14, 41$.`,
      ),
      num(
        m`$\displaystyle\sum_{k=1}^{5} k^2 = ?$`,
        55,
        m`$1 + 4 + 9 + 16 + 25$.`,
      ),
      expr(
        m`Find a formula for the $n$th term of $3, 7, 11, 15, \dots$`,
        "4n - 1",
        m`Up 4 each time, starting at 3: $4n - 1$.`,
        { vars: ["n"], domain: [1, 10] },
      ),
    ),
    quiz(
      num(
        m`The 10th Fibonacci number?`,
        55,
        m`$1, 1, 2, 3, 5, 8, 13, 21, 34, 55$.`,
      ),
      num(
        m`$\displaystyle\sum_{k=1}^{100} k = ?$`,
        5050,
        m`$\tfrac{100 \cdot 101}{2}$.`,
      ),
      num(m`$\displaystyle\sum_{i=2}^{4} (-1)^i\, i = ?$`, 3, m`$2 - 3 + 4$.`),
      choose(
        m`$a_n = (-1)^{n+1}$ gives…`,
        [
          m`$1, -1, 1, -1, \dots$`,
          m`$-1, 1, -1, 1, \dots$`,
          m`$1, 1, 1, \dots$`,
          m`$0, 1, 0, 1, \dots$`,
        ],
        0,
        m`$n = 1$ gives $(-1)^2 = 1$.`,
      ),
    ),
  ),

  lesson(
    "arithmetic-geometric",
    "Arithmetic and geometric sequences",
    "Find terms and sums of arithmetic and geometric sequences, including infinite geometric series.",
    read(
      "Arithmetic sequences",
      m`An **arithmetic sequence** adds the same **common difference** $d$ at each step:
$$a, \; a + d, \; a + 2d, \; a + 3d, \dots \qquad a_n = a + (n - 1)d.$$
It's the sequence version of a linear function, and its dots lie on a line with slope $d$.

To add up the first $n$ terms, use the trick the young Gauss is supposed to have found: write the sum forwards and backwards and add. Every pair adds to (first + last), and there are $n$ pairs, which counts every term twice, so
$$S_n = \frac{n}{2}(a_1 + a_n) = \frac n2\big[2a + (n - 1)d\big].$$
"The number of terms times the average of the first and last" is an easy way to remember it. The sum $1 + 2 + \dots + 100$ is $\tfrac{100}{2}(1 + 100) = 5050$.`,
    ),
    read(
      "Geometric sequences",
      m`A **geometric sequence** multiplies by the same **common ratio** $r$ at each step:
$$a, \; ar, \; ar^2, \; ar^3, \dots \qquad a_n = ar^{n-1}.$$
It's the sequence version of an exponential function: compound interest and population growth produce geometric sequences.

For the sum, write $S_n = a + ar + \dots + ar^{n-1}$, multiply by $r$ to get $rS_n = ar + \dots + ar^n$, and subtract: almost everything cancels, leaving $S_n - rS_n = a - ar^n$. So (for $r \ne 1$)
$$S_n = a\,\frac{1 - r^n}{1 - r}.$$
The famous chessboard legend (one grain of rice on the first square, doubling on each of the 64) asks for $\tfrac{2^{64} - 1}{2 - 1}$ grains, about $1.8 \times 10^{19}$: far more rice than has ever been grown.`,
    ),
    read(
      "Infinite geometric series",
      m`Can you add up **infinitely** many numbers? Sometimes. Consider $\tfrac12 + \tfrac14 + \tfrac18 + \dots$: walk halfway to a wall, then half the remaining distance, and so on. The partial sums are $\tfrac12, \tfrac34, \tfrac78, \dots$, getting as close to 1 as you like, so we say the series **converges** with sum 1.

In general, look at $S_n = a\dfrac{1 - r^n}{1 - r}$. If $|r| < 1$, then $r^n \to 0$ as $n$ grows, and
$$\sum_{n=1}^{\infty} ar^{n-1} = a + ar + ar^2 + \dots = \frac{a}{1 - r}.$$
If $|r| \ge 1$, the terms don't shrink to zero and the series **diverges**: it has no sum.

A nice application: repeating decimals are geometric series. $0.\overline{36} = 0.36 + 0.0036 + \dots$ has $a = 0.36$ and $r = 0.01$, so it equals $\dfrac{0.36}{0.99} = \dfrac{4}{11}$.`,
    ),
    graph(
      "Partial sums",
      m`The partial sums of $1 + r + r^2 + \dots$, drawn as the curve $S(x) = \dfrac{1 - r^x}{1 - r}$ (the sums are its values at whole numbers $x$). The grey line is the limit $\dfrac{1}{1 - r}$.`,
      {
        fns: [
          { expr: "(1 - a^x)/(1 - a)" },
          { expr: "1/(1 - a)", color: "#b9b5ab" },
        ],
        params: [{ name: "a", value: 0.5, min: 0.05, max: 0.9 }],
        x: [0, 20],
        y: [0, 11],
      },
      m`The slider is $r$. Push it towards 1: the limit grows and the sums take longer to get there. At $r = 1$ or above, there's no limit at all.`,
    ),
    example(
      "A geometric sum",
      m`Find $3 + 6 + 12 + \dots + 768$.`,
      m`$a = 3$, $r = 2$. The last term $3 \cdot 2^{n-1} = 768$ gives $2^{n-1} = 256$, so $n = 9$.`,
      m`$S_9 = 3\,\dfrac{1 - 2^9}{1 - 2} = 3(511) = 1533$.`,
    ),
    practice(
      num(
        m`The 20th term of the arithmetic sequence $5, 9, 13, \dots$?`,
        81,
        m`$5 + 19 \cdot 4$.`,
      ),
      num(
        m`The sum of the first 30 terms of $2, 5, 8, \dots$?`,
        1365,
        m`$a_{30} = 2 + 29 \cdot 3 = 89$; $S = \tfrac{30}{2}(2 + 89) = 1365$.`,
      ),
      num(
        m`The 6th term of the geometric sequence $2, 6, 18, \dots$?`,
        486,
        m`$2 \cdot 3^5$.`,
      ),
      num(m`$8 + 4 + 2 + 1 + \dots = ?$`, 16, m`$\dfrac{8}{1 - 1/2}$.`),
    ),
    quiz(
      choose(
        m`$5, 15, 45, 135, \dots$ is…`,
        [
          m`arithmetic with $d = 10$`,
          m`geometric with $r = 3$`,
          m`neither`,
          m`both`,
        ],
        1,
        m`Each term is 3 times the last.`,
      ),
      num(
        m`$1 - \tfrac13 + \tfrac19 - \dots = ?$`,
        0.75,
        m`$a = 1$, $r = -\tfrac13$: $\dfrac{1}{4/3} = \tfrac34$.`,
      ),
      choose(
        m`Does $1 + 1.1 + 1.21 + \dots$ have a sum?`,
        [m`Yes, $\tfrac{1}{1 - 1.1}$`, m`No, it diverges`, m`Yes, 10`],
        1,
        m`$r = 1.1 > 1$.`,
      ),
      num(
        m`Write $0.\overline{7}$ as a fraction. What is the denominator in lowest terms?`,
        9,
        m`$\dfrac{0.7}{1 - 0.1} = \tfrac79$.`,
      ),
    ),
  ),

  lesson(
    "binomial-theorem",
    "Induction and the binomial theorem",
    "Prove statements by mathematical induction and expand powers of binomials with the binomial theorem.",
    read(
      "Mathematical induction",
      m`How can you prove that a formula like $1 + 2 + \dots + n = \tfrac{n(n + 1)}2$ holds for **every** positive integer $n$? Checking cases never finishes. **Mathematical induction** does it in two steps, like knocking over an infinite row of dominoes:
1. **Base case.** Show the statement is true for $n = 1$. (The first domino falls.)
2. **Induction step.** Show that **if** it's true for some $n = k$, **then** it's true for $n = k + 1$. (Each domino knocks over the next.)

Then it's true for 1, so for 2, so for 3, and so on, for all $n$.

**Example.** Base case: $1 = \tfrac{1 \cdot 2}{2}$. ✓ Induction step: assume $1 + \dots + k = \tfrac{k(k + 1)}2$ (the **induction hypothesis**). Then
$$1 + \dots + k + (k + 1) = \frac{k(k+1)}{2} + (k + 1) = \frac{(k + 1)(k + 2)}{2},$$
which is the formula with $n = k + 1$. ✓

The key move in every induction step: find the $n = k$ statement inside the $n = k + 1$ one, and use the hypothesis on it.`,
    ),
    read(
      "Expanding $(a + b)^n$",
      m`Multiplying out powers of a binomial shows a pattern:
$$\begin{aligned}(a + b)^2 &= a^2 + 2ab + b^2 \\ (a+b)^3 &= a^3 + 3a^2b + 3ab^2 + b^3 \\ (a+b)^4 &= a^4 + 4a^3b + 6a^2b^2 + 4ab^3 + b^4\end{aligned}$$
In $(a + b)^n$ there are $n + 1$ terms; the powers of $a$ count down from $n$ to 0 while the powers of $b$ count up, always adding to $n$.

The coefficients form **Pascal's triangle**: each row starts and ends with 1, and every other number is the sum of the two above it.
- row 1: 1, 1
- row 2: 1, 2, 1
- row 3: 1, 3, 3, 1
- row 4: 1, 4, 6, 4, 1
- row 5: 1, 5, 10, 10, 5, 1`,
    ),
    read(
      "The binomial theorem",
      m`Writing rows of Pascal's triangle gets slow for large $n$. The entries have a formula, the **binomial coefficient**
$$\binom{n}{r} = \frac{n!}{r!\,(n - r)!},$$
where $n! = 1 \cdot 2 \cdots n$ (and $0! = 1$). It counts the ways to choose $r$ things from $n$: expanding $(a + b)^n$ means choosing $a$ or $b$ from each of the $n$ brackets, and $\binom nr$ counts the ways to choose $b$ exactly $r$ times. So

**Binomial theorem.**
$$(a + b)^n = \sum_{r=0}^{n}\binom nr a^{n-r}b^r = a^n + \binom n1a^{n-1}b + \binom n2a^{n-2}b^2 + \dots + b^n.$$

You can find a single term without expanding everything: the term containing $b^r$ is $\binom nr a^{n-r}b^r$. In $(2x - 1)^{10}$, the $x^8$ term has $r = 2$: $\binom{10}{2}(2x)^8(-1)^2 = 45 \cdot 256x^8 = 11520x^8$.`,
    ),
    example(
      "Expand with the theorem",
      m`Expand $(x - 2)^4$.`,
      m`Coefficients from row 4: $1, 4, 6, 4, 1$, with $a = x$ and $b = -2$.`,
      m`$x^4 + 4x^3(-2) + 6x^2(4) + 4x(-8) + 16$.`,
      m`$= x^4 - 8x^3 + 24x^2 - 32x + 16$.`,
    ),
    practice(
      num(
        m`$\dbinom{7}{3} = ?$`,
        35,
        m`$\dfrac{7 \cdot 6 \cdot 5}{3 \cdot 2 \cdot 1}$.`,
      ),
      num(
        m`The coefficient of $x^2$ in $(x + 3)^5$?`,
        270,
        m`$r = 3$: $\binom53 3^3 = 10 \cdot 27$.`,
      ),
      expr(
        m`Expand $(x + 1)^3$.`,
        "x^3 + 3x^2 + 3x + 1",
        m`Row 3: $1, 3, 3, 1$.`,
      ),
      written(
        m`Prove by induction that $2 + 4 + \dots + 2n = n(n + 1)$ for every positive integer $n$.`,
        m`Base case n = 1: 2 = 1·2. Induction step: assume 2 + 4 + ... + 2k = k(k + 1). Then 2 + 4 + ... + 2k + 2(k + 1) = k(k + 1) + 2(k + 1) = (k + 1)(k + 2), which is the formula for n = k + 1. So it holds for all n.`,
        m`Base: $2 = 1 \cdot 2$. Step: if the sum to $2k$ is $k(k+1)$, adding $2(k + 1)$ gives $k(k + 1) + 2(k + 1) = (k + 1)(k + 2)$, the formula for $n = k + 1$.`,
      ),
    ),
    quiz(
      num(m`How many terms does $(a + b)^{12}$ have?`, 13, m`$n + 1$.`),
      num(m`$\dbinom{10}{0} + \dbinom{10}{10} = ?$`, 2, m`Both are 1.`),
      num(
        m`The coefficient of $x^3$ in $(2x + 1)^4$?`,
        32,
        m`$r = 1$: $\binom41 (2x)^3 = 4 \cdot 8x^3$.`,
      ),
      choose(
        m`In an induction proof, the induction step shows…`,
        [
          m`the statement for $n = 1$`,
          m`if it holds for $k$, it holds for $k + 1$`,
          m`it holds for a few values`,
          m`it holds for $k$`,
        ],
        1,
        m`That's what makes each domino knock over the next.`,
      ),
    ),
  ),

  chapterTest(
    "test-sequences",
    "Chapter 11 test",
    m`Ten questions on chapter 11: sequences and sigma notation, arithmetic and geometric sequences and series, and the binomial theorem.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. This is the last chapter test of the course.`,
    num(m`For $a_n = 3n - n^2$, what is $a_5$?`, -10, m`$15 - 25$.`),
    num(
      m`$a_1 = 1$, $a_n = a_{n-1} + n$. What is $a_5$?`,
      15,
      m`$1, 3, 6, 10, 15$.`,
    ),
    num(m`$\displaystyle\sum_{k=1}^{4}(2k + 1) = ?$`, 24, m`$3 + 5 + 7 + 9$.`),
    num(m`The 15th term of $-4, -1, 2, 5, \dots$?`, 38, m`$-4 + 14 \cdot 3$.`),
    num(
      m`The sum of the first 50 odd numbers?`,
      2500,
      m`$\tfrac{50}{2}(1 + 99) = 2500 = 50^2$.`,
    ),
    num(
      m`The 5th term of $81, 27, 9, \dots$?`,
      1,
      m`$81 \cdot \left(\tfrac13\right)^4$.`,
    ),
    num(
      m`$\displaystyle\sum_{k=1}^{6} 2^{k} = ?$`,
      126,
      m`$2\,\dfrac{2^6 - 1}{2 - 1} = 126$.`,
    ),
    num(
      m`$6 - 2 + \tfrac23 - \dots = ?$`,
      4.5,
      m`$\dfrac{6}{1 + 1/3} = \tfrac{9}{2}$.`,
    ),
    num(m`$\dbinom{8}{2} = ?$`, 28, m`$\dfrac{8 \cdot 7}{2}$.`),
    num(m`The constant term in $(x + 2)^5$?`, 32, m`$r = 5$: $2^5$.`),
  ),
);
