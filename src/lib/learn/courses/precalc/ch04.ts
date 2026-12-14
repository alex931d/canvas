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

/** Chapter 4: exponential and logarithmic functions. */
export const CH4 = chapter(
  "exp-log",
  "Exponential and logarithmic functions",
  "Functions that grow by multiplying, the number e, logarithms as their inverses, the log laws, and models of growth and decay.",

  lesson(
    "exponentials",
    "Exponential functions",
    "Graph exponential functions, use the number e, and calculate compound interest.",
    read(
      "Growth by multiplying",
      m`A linear function grows by **adding** the same amount at each step. An **exponential** function grows by **multiplying** by the same factor:
$$f(x) = a^x \qquad (a > 0,\ a \ne 1).$$
$a$ is the **base**. Each time $x$ goes up by 1, $f(x)$ is multiplied by $a$.

Earlier we defined $a^x$ for whole numbers, negatives and fractions; for an irrational $x$ like $\sqrt2$, $a^x$ is the limit of $a^{1.4}, a^{1.41}, a^{1.414}, \dots$, so $a^x$ makes sense for every real $x$ and all the exponent laws still hold.

The difference from linear growth is dramatic. Start with 1 and compare adding 2 each step with doubling: after 10 steps, $1 + 20 = 21$ against $2^{10} = 1024$; after 30 steps, $61$ against over a billion. Eventually an exponential with base above 1 outgrows **any** polynomial.`,
    ),
    read(
      "The graphs",
      m`Every graph $y = a^x$ passes through $(0, 1)$, since $a^0 = 1$, and through $(1, a)$. It never touches the $x$-axis, since $a^x > 0$ always:
- **$a > 1$**: rises from left to right, hugging the $x$-axis on the left ($a^x \to 0$ as $x \to -\infty$). That's **exponential growth**.
- **$0 < a < 1$**: falls from left to right, flattening towards the axis on the right. That's **exponential decay**. Since $\left(\tfrac12\right)^x = 2^{-x}$, it's just the growth graph reflected in the $y$-axis.

So the domain is all real numbers, the range is $(0, \infty)$, and the $x$-axis is a horizontal asymptote. Transformations work as before: $y = 3 - 2^{x+1}$ is $2^x$ shifted left 1, reflected in the $x$-axis and shifted up 3, with asymptote $y = 3$.`,
    ),
    read(
      "Compound interest and the number e",
      m`If a principal $P$ earns annual interest rate $r$, **compounded** $n$ times a year, then after $t$ years it's worth
$$A = P\left(1 + \frac rn\right)^{nt}.$$
Each compounding period multiplies the balance by $1 + \tfrac rn$, and there are $nt$ periods.

More frequent compounding pays a little more, but not without limit. Take $P = 1$, $r = 100\%$ and $t = 1$, and let $n$ grow: $n = 1$ gives $2$; $n = 12$ gives about $2.613$; $n = 365$ gives $2.7146$; $n = 1{,}000{,}000$ gives $2.71828\ldots$ The values approach a fixed number,
$$e \approx 2.718281828,$$
one of the most important constants in mathematics. Compounding **continuously** gives
$$A = Pe^{rt}.$$

The **natural exponential function** $f(x) = e^x$ sits between $2^x$ and $3^x$. Calculus explains why it's the natural base: it's the only exponential whose slope at every point equals its own height.`,
    ),
    graph(
      "Change the base",
      m`$y = a^x$ (teal) against $y = e^x$ (grey). Below $a = 1$ the graph decays instead of growing; at exactly $a = 1$ it's a flat line, which is why the base can't be 1.`,
      {
        fns: [{ expr: "a^x" }, { expr: "exp(x)", color: "#b9b5ab" }],
        params: [{ name: "a", value: 2, min: 0.2, max: 4 }],
        x: [-4, 4],
        y: [-1, 10],
        points: [{ x: 0, y: 1, label: "(0, 1)" }],
      },
    ),
    example(
      "Compound interest",
      m`5000 dollars is invested at 4% a year. How much is it worth after 10 years, compounded monthly? And continuously?`,
      m`Monthly: $A = 5000\left(1 + \tfrac{0.04}{12}\right)^{120} \approx 5000(1.4908) \approx 7454.16$ dollars.`,
      m`Continuously: $A = 5000e^{0.4} \approx 5000(1.4918) \approx 7459.12$ dollars.`,
      m`Continuous compounding earns only about 5 dollars more: the extra frequency matters less and less.`,
    ),
    practice(
      num(
        m`If $f(x) = 3^x$, what is $f(-2)$? (decimal)`,
        1 / 9,
        m`$3^{-2} = \tfrac19 \approx 0.111$.`,
        { tol: 0.002 },
      ),
      choose(
        m`What is the horizontal asymptote of $y = 2^x + 5$?`,
        [m`$y = 0$`, m`$y = 5$`, m`$y = 2$`, m`$x = 5$`],
        1,
        m`$2^x \to 0$ as $x \to -\infty$, so $y \to 5$.`,
      ),
      num(
        m`1000 dollars is invested at 6% compounded quarterly for 2 years. What is it worth? (dollars, 2 decimal places)`,
        1000 * Math.pow(1.015, 8),
        m`$1000(1.015)^8 \approx 1126.49$.`,
        { tol: 0.01 },
      ),
    ),
    quiz(
      choose(
        m`Which function shows exponential **decay**?`,
        [m`$y = 1.5^x$`, m`$y = 0.8^x$`, m`$y = x^{0.8}$`, m`$y = e^x$`],
        1,
        m`A base between 0 and 1.`,
      ),
      choose(
        m`The range of $y = e^x$ is…`,
        [
          m`all real numbers`,
          m`$[0, \infty)$`,
          m`$(0, \infty)$`,
          m`$(1, \infty)$`,
        ],
        2,
        m`$e^x$ is always positive but gets as close to 0 as you like.`,
      ),
      num(
        m`200 dollars is compounded continuously at 5% for 10 years. What is it worth? (dollars, 2 decimal places)`,
        200 * Math.exp(0.5),
        m`$200e^{0.5} \approx 329.74$.`,
        { tol: 0.01 },
      ),
      choose(
        m`The graph of $y = 2^{-x}$ is the graph of $y = 2^x$…`,
        [
          m`reflected in the $y$-axis`,
          m`reflected in the $x$-axis`,
          m`shifted down 1`,
          m`unchanged`,
        ],
        0,
        m`Replacing $x$ by $-x$ reflects in the $y$-axis.`,
      ),
    ),
  ),

  lesson(
    "logarithms",
    "Logarithmic functions",
    "Switch between exponential and logarithmic form, evaluate logs, and graph log functions.",
    read(
      "The inverse of an exponential",
      m`$f(x) = a^x$ is one-to-one (it always rises, or always falls), so it has an inverse. That inverse is the **logarithm with base $a$**:
$$\log_a x = y \quad\iff\quad a^y = x.$$
In words: **$\log_a x$ is the exponent you put on $a$ to get $x$.** So $\log_2 8 = 3$ because $2^3 = 8$, and $\log_{10} 0.01 = -2$ because $10^{-2} = 0.01$.

Being able to switch between the two forms is the key skill:
$$\log_5 25 = 2 \;\leftrightarrow\; 5^2 = 25 \qquad 10^{0.3} \approx 2 \;\leftrightarrow\; \log_{10} 2 \approx 0.3.$$

Because they're inverses, each undoes the other:
$$\log_a(a^x) = x \qquad a^{\log_a x} = x.$$
And since $a^0 = 1$ and $a^1 = a$: $\log_a 1 = 0$ and $\log_a a = 1$.`,
    ),
    read(
      "Common and natural logarithms",
      m`Two bases get special names, and calculators have buttons for both:
- the **common logarithm**, base 10, written $\log x$ with no base;
- the **natural logarithm**, base $e$, written $\ln x$. So $\ln x = y$ means $e^y = x$.

$\ln$ is the one used throughout calculus and science. A few values worth knowing: $\ln 1 = 0$, $\ln e = 1$, $\ln e^5 = 5$, $e^{\ln 7} = 7$.

Logarithms are only defined for **positive** inputs: $a^y$ is always positive, so no exponent gives 0 or a negative number. $\log(-3)$ and $\ln 0$ don't exist. That's the domain restriction promised in chapter 2: the domain of $\log_a(x - 2)$ is $x > 2$.`,
    ),
    read(
      "The graphs",
      m`The graph of $y = \log_a x$ is the graph of $y = a^x$ **reflected in the line $y = x$**, because they're inverses. So everything about the exponential graph flips:
- it passes through $(1, 0)$ (and $(a, 1)$);
- its domain is $(0, \infty)$ and its range is all real numbers;
- the **$y$-axis** is a vertical asymptote: as $x \to 0^+$, $\log_a x \to -\infty$ (for $a > 1$);
- for $a > 1$ it rises, but ever more slowly: $\log_{10}$ of a million is only 6.

That slow growth is the mirror image of the exponential's explosive growth, and it's why logarithms are used to measure quantities that vary over huge ranges (earthquakes, sound, acidity).

Transformations work as usual: $y = \ln(x + 3) - 1$ is $\ln x$ moved left 3 and down 1, with vertical asymptote $x = -3$.`,
    ),
    graph(
      "Mirror images",
      m`$y = a^x$ (teal) and $y = \log_a x$ (purple), reflected in $y = x$ (grey). Here $\log_a x$ is drawn as $\dfrac{\ln x}{\ln a}$; the next lesson shows why that works.`,
      {
        fns: [
          { expr: "a^x" },
          { expr: "ln(x)/ln(a)", color: "#8a6fc0" },
          { expr: "x", color: "#b9b5ab" },
        ],
        params: [{ name: "a", value: 2, min: 1.2, max: 5 }],
        x: [-5, 7],
        y: [-4, 6],
      },
    ),
    example(
      "Evaluate logs without a calculator",
      m`Find $\log_3 81$, $\log_4 \tfrac1{16}$ and $\log_{8} 2$.`,
      m`$3^4 = 81$, so $\log_3 81 = 4$.`,
      m`$4^{-2} = \tfrac1{16}$, so $\log_4 \tfrac1{16} = -2$.`,
      m`$8^{1/3} = 2$, so $\log_8 2 = \tfrac13$.`,
    ),
    practice(
      num(m`$\log_2 32 = ?$`, 5, m`$2^5 = 32$.`),
      num(m`$\log 0.001 = ?$`, -3, m`$10^{-3} = 0.001$.`),
      num(m`$\ln e^{4} = ?$`, 4, m`$\ln$ undoes $e^x$.`),
      choose(
        m`What is the domain of $f(x) = \log_3(x - 2)$?`,
        [
          m`$(2, \infty)$`,
          m`$[2, \infty)$`,
          m`$(0, \infty)$`,
          m`all real numbers`,
        ],
        0,
        m`Need $x - 2 > 0$.`,
      ),
    ),
    quiz(
      choose(
        m`$\log_5 x = 3$ in exponential form is…`,
        [m`$x^3 = 5$`, m`$5^3 = x$`, m`$3^5 = x$`, m`$5^x = 3$`],
        1,
        m`The base raised to the log gives the input.`,
      ),
      num(m`$\log_{9} 3 = ?$`, 0.5, m`$9^{1/2} = 3$.`),
      num(m`$e^{\ln 6} = ?$`, 6, m`They undo each other.`),
      choose(
        m`The vertical asymptote of $y = \ln(x + 4)$ is…`,
        [m`$x = 0$`, m`$x = -4$`, m`$x = 4$`, m`$y = 4$`],
        1,
        m`$\ln x$ shifted left 4.`,
      ),
    ),
  ),

  lesson(
    "log-laws-equations",
    "Laws of logarithms and solving equations",
    "Expand and combine logarithms, change base, and solve exponential and logarithmic equations.",
    read(
      "The three laws",
      m`Logarithms are exponents, so the exponent laws turn into **log laws**. For positive $A$ and $B$:
$$\log_a(AB) = \log_a A + \log_a B \qquad \log_a\frac AB = \log_a A - \log_a B \qquad \log_a(A^C) = C\log_a A.$$

The first is $a^m a^n = a^{m+n}$ in disguise: multiplying numbers adds their exponents. (This is how slide rules multiplied: by adding lengths.)

They work in both directions:
- **expanding**: $\ln\dfrac{x^2\sqrt{y}}{z} = 2\ln x + \tfrac12\ln y - \ln z$;
- **combining**: $3\log 2 + \log 5 - \log 4 = \log\dfrac{8 \cdot 5}{4} = \log 10 = 1$.

There is **no** law for the log of a sum: $\log(A + B)$ is not $\log A + \log B$. And $\dfrac{\log A}{\log B}$ is not $\log\dfrac AB$.`,
    ),
    read(
      "Changing the base",
      m`Calculators only have $\log$ and $\ln$. To find $\log_2 10$, let $y = \log_2 10$, so $2^y = 10$. Take $\ln$ of both sides and use the power law: $y\ln 2 = \ln 10$, so $y = \dfrac{\ln 10}{\ln 2} \approx 3.32$. In general:
$$\log_b x = \frac{\log_a x}{\log_a b} = \frac{\ln x}{\ln b}.$$

So every logarithm is just a constant multiple of $\ln$: the graphs of all log functions are vertical stretches of each other, which is what the slider in the last lesson's graph was showing.`,
    ),
    read(
      "Solving equations",
      m`**Exponential equations** (the unknown in an exponent): isolate the exponential, then take a log of both sides to bring the exponent down.
$$3^{x+2} = 7 \;\Rightarrow\; (x + 2)\ln 3 = \ln 7 \;\Rightarrow\; x = \frac{\ln 7}{\ln 3} - 2 \approx -0.229.$$
If both sides can be written with the same base, it's quicker to compare exponents: $4^x = 8$ is $2^{2x} = 2^3$, so $x = \tfrac32$. Equations like $e^{2x} - e^x - 6 = 0$ are quadratics in $u = e^x$: $(u - 3)(u + 2) = 0$, and since $e^x > 0$ only $e^x = 3$ works, so $x = \ln 3$.

**Logarithmic equations** (the unknown inside a log): combine into a single log, then rewrite in exponential form.
$$\log_2(x + 2) + \log_2 x = 3 \;\Rightarrow\; \log_2\big(x(x + 2)\big) = 3 \;\Rightarrow\; x^2 + 2x = 8,$$
so $x = 2$ or $x = -4$. **Always check**: $x = -4$ would need $\log_2(-4)$, so it's rejected, and the only solution is $x = 2$.`,
    ),
    example(
      "Doubling time",
      m`How long does money take to double at 5% compounded continuously?`,
      m`Solve $Pe^{0.05t} = 2P$. The $P$ cancels: $e^{0.05t} = 2$.`,
      m`Take $\ln$: $0.05t = \ln 2$, so $t = \dfrac{\ln 2}{0.05} \approx 13.86$ years.`,
      m`Notice the answer doesn't depend on how much you start with.`,
    ),
    practice(
      num(
        m`Combine and evaluate: $\log_2 24 - \log_2 3$.`,
        3,
        m`$\log_2 8 = 3$.`,
      ),
      num(
        m`Use the change-of-base formula: $\log_3 20$ to 3 decimal places.`,
        Math.log(20) / Math.log(3),
        m`$\dfrac{\ln 20}{\ln 3} \approx 2.727$.`,
        { tol: 0.002 },
      ),
      num(m`Solve $4^x = 8$.`, 1.5, m`$2^{2x} = 2^3$, so $x = \tfrac32$.`),
      num(
        m`Solve $\log_2(x + 2) + \log_2 x = 3$.`,
        2,
        m`$x^2 + 2x = 8$: $x = 2$ (and $-4$, which is rejected).`,
      ),
    ),
    quiz(
      choose(
        m`$\log(10x^3)$ expands to…`,
        [m`$1 + 3\log x$`, m`$3 + \log x$`, m`$3\log(10x)$`, m`$10 + 3\log x$`],
        0,
        m`$\log 10 + \log x^3 = 1 + 3\log x$.`,
      ),
      num(
        m`Solve $e^{2x} = 5$ to 3 decimal places.`,
        Math.log(5) / 2,
        m`$x = \tfrac12\ln 5 \approx 0.805$.`,
        { tol: 0.002 },
      ),
      num(
        m`Solve $\ln(x - 1) = 2$ to 3 decimal places.`,
        Math.exp(2) + 1,
        m`$x - 1 = e^2$, so $x \approx 8.389$.`,
        { tol: 0.002 },
      ),
      choose(
        m`Which is a correct log law?`,
        [
          m`$\log(A + B) = \log A + \log B$`,
          m`$\log(A/B) = \log A / \log B$`,
          m`$\log(A^2) = 2\log A$`,
          m`$(\log A)^2 = 2\log A$`,
        ],
        2,
        m`The power law. The others are common mistakes.`,
      ),
    ),
  ),

  lesson(
    "exponential-models",
    "Modelling with exponential functions",
    "Build and use models of exponential growth, radioactive decay and Newton's law of cooling.",
    read(
      "Growth at a constant relative rate",
      m`Many quantities grow by the same **percentage** in each unit of time: a bacteria culture, an investment, a population with plenty of room. If the relative growth rate is $r$ (as a decimal, per unit time) and the starting amount is $n_0$, then
$$n(t) = n_0e^{rt}.$$
(An equivalent form is $n(t) = n_0 \cdot b^{t}$ with $b = e^r$; both describe the same thing.)

To **build** a model from data, you usually know $n_0$ and one later value, and solve for $r$. Suppose a culture has 500 cells, and 2000 three hours later: $2000 = 500e^{3r}$, so $e^{3r} = 4$ and $r = \tfrac{\ln 4}{3} \approx 0.462$. Then you can predict: after 5 hours, $n(5) = 500e^{0.462 \cdot 5} \approx 5040$ cells.

The **doubling time** depends only on $r$: $e^{rT} = 2$ gives $T = \dfrac{\ln 2}{r}$.`,
    ),
    read(
      "Radioactive decay",
      m`Radioactive substances decay at a rate proportional to how much is left, so their mass follows
$$m(t) = m_0e^{-rt}.$$
Physicists describe the rate by the **half-life** $h$: the time for half of any sample to decay. Setting $m(h) = \tfrac12m_0$ gives $e^{-rh} = \tfrac12$, so
$$r = \frac{\ln 2}{h}.$$
Equivalently $m(t) = m_0\left(\tfrac12\right)^{t/h}$: after one half-life, half is left; after two, a quarter; after ten, about a thousandth.

Carbon-14 has a half-life of about 5730 years, which is how **radiocarbon dating** works: a living thing keeps a steady level of carbon-14, and after it dies the level decays. If a bone has 30% of the original carbon-14, then $0.3 = \left(\tfrac12\right)^{t/5730}$, so $t = 5730\,\dfrac{\ln 0.3}{\ln 0.5} \approx 9950$ years.`,
    ),
    read(
      "Newton's law of cooling",
      m`A hot cup of coffee doesn't cool towards zero, but towards the **room** temperature. Newton's law of cooling says the **difference** between the object's temperature and its surroundings decays exponentially:
$$T(t) = T_s + D_0e^{-kt},$$
where $T_s$ is the surrounding temperature and $D_0$ is the starting difference.

Coffee at 90°C in a 20°C room: $T(t) = 20 + 70e^{-kt}$. If it's 60°C after 10 minutes, then $40 = 70e^{-10k}$, so $k = \tfrac{1}{10}\ln\tfrac74 \approx 0.056$. It reaches a drinkable 50°C when $70e^{-kt} = 30$, at $t = \dfrac{\ln(7/3)}{0.056} \approx 15$ minutes.

All three models share one idea: something changes at a rate **proportional to its own size**. That's what makes a process exponential, and in calculus it becomes the differential equation $y' = ky$.`,
    ),
    graph(
      "Half-lives",
      m`$m(t) = 100\left(\tfrac12\right)^{t/h}$: 100 grams of a substance with half-life $h$ years. The grey lines mark 50 and 25 grams.`,
      {
        fns: [
          { expr: "100*(1/2)^(x/h)" },
          { expr: "50", color: "#b9b5ab" },
          { expr: "25", color: "#b9b5ab" },
        ],
        params: [{ name: "h", value: 5, min: 1, max: 20 }],
        x: [0, 40],
        y: [0, 110],
      },
      m`Wherever you start on the curve, it takes $h$ years to halve. That's what "half-life" means.`,
    ),
    example(
      "A population model",
      m`A town had 12,000 people in 2010 and 15,000 in 2020. Assuming exponential growth, predict 2035.`,
      m`With $t$ in years since 2010: $15000 = 12000e^{10r}$, so $e^{10r} = 1.25$ and $r = \tfrac{\ln 1.25}{10} \approx 0.0223$.`,
      m`For 2035, $t = 25$: $n(25) = 12000e^{25r} = 12000(1.25)^{2.5} \approx 20{,}960$ people.`,
    ),
    practice(
      num(
        m`A substance has a half-life of 8 days. What fraction of it is left after 24 days? (decimal)`,
        0.125,
        m`Three half-lives: $\left(\tfrac12\right)^3 = \tfrac18$.`,
      ),
      num(
        m`A population grows at a continuous rate of 3% a year. What is its doubling time? (years, 1 decimal place)`,
        Math.log(2) / 0.03,
        m`$\dfrac{\ln 2}{0.03} \approx 23.1$ years.`,
        { tol: 0.06 },
      ),
      num(
        m`Find the decay rate $r$ for a half-life of 10 years, to 4 decimal places.`,
        Math.log(2) / 10,
        m`$r = \dfrac{\ln 2}{10} \approx 0.0693$.`,
        { tol: 0.0002 },
      ),
    ),
    quiz(
      num(
        m`Bacteria grow as $n(t) = 200e^{0.5t}$ ($t$ in hours). How many after 4 hours? (nearest whole number)`,
        200 * Math.exp(2),
        m`$200e^{2} \approx 1478$.`,
        { tol: 0.6 },
      ),
      num(
        m`80 g of a substance with half-life 3 years: how many grams after 9 years?`,
        10,
        m`Three halvings: $80 \to 40 \to 20 \to 10$.`,
      ),
      choose(
        m`In Newton's law of cooling, what decays exponentially?`,
        [
          m`the temperature itself`,
          m`the difference from the surrounding temperature`,
          m`the surrounding temperature`,
          m`the rate of cooling only`,
        ],
        1,
        m`$T - T_s = D_0e^{-kt}$.`,
      ),
      num(
        m`A quantity triples every 5 years. By what factor does it grow in 15 years?`,
        27,
        m`Three tripling periods: $3^3 = 27$.`,
      ),
    ),
  ),

  chapterTest(
    "test-exp-log",
    "Chapter 4 test",
    m`Ten questions on chapter 4: exponential graphs and compound interest, logarithms, the log laws, solving equations, and growth and decay models.

No hints and no AI help. A calculator is fine. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    choose(
      m`Which point is on the graph of every $y = a^x$?`,
      [m`$(1, 0)$`, m`$(0, 1)$`, m`$(1, 1)$`, m`$(0, 0)$`],
      1,
      m`$a^0 = 1$.`,
    ),
    num(
      m`800 dollars is invested at 3% compounded monthly for 5 years. What is it worth? (dollars, 2 decimal places)`,
      800 * Math.pow(1 + 0.03 / 12, 60),
      m`$800(1.0025)^{60} \approx 929.37$.`,
      { tol: 0.01 },
    ),
    num(m`$\log_4 64 = ?$`, 3, m`$4^3 = 64$.`),
    num(m`$\log_2 \tfrac18 = ?$`, -3, m`$2^{-3} = \tfrac18$.`),
    choose(
      m`The domain of $y = \log(5 - x)$ is…`,
      [m`$x < 5$`, m`$x > 5$`, m`$x \le 5$`, m`all real numbers`],
      0,
      m`Need $5 - x > 0$.`,
    ),
    num(m`Evaluate $\log 25 + \log 4$.`, 2, m`$\log 100 = 2$.`),
    num(
      m`Solve $5^{x} = 40$ to 3 decimal places.`,
      Math.log(40) / Math.log(5),
      m`$x = \dfrac{\ln 40}{\ln 5} \approx 2.292$.`,
      { tol: 0.002 },
    ),
    num(m`Solve $\log_3(2x + 1) = 2$.`, 4, m`$2x + 1 = 9$.`),
    expr(
      m`Write $2\ln x - \ln y$ as a single logarithm $\ln(\ldots)$. Enter what goes inside.`,
      "x^2/y",
      m`$\ln\dfrac{x^2}{y}$.`,
      { vars: ["x", "y"], domain: [1, 4] },
    ),
    num(
      m`A sample loses half its mass every 12 hours. After how many hours is $\tfrac1{16}$ of it left?`,
      48,
      m`Four half-lives: $4 \times 12 = 48$.`,
    ),
  ),
);
