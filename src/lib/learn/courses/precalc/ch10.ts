import {
  chapter,
  chapterTest,
  choose,
  example,
  graph,
  lesson,
  num,
  practice,
  quiz,
  read,
} from "../../types";

const m = String.raw;

/** Chapter 10: the conic sections. */
export const CH10 = chapter(
  "conics",
  "Conic sections",
  "Parabolas, ellipses and hyperbolas defined geometrically, their equations, foci and asymptotes, and how to recognise a shifted conic.",

  lesson(
    "parabolas",
    "Parabolas",
    "Use the focus–directrix definition of a parabola and read the focus and directrix from its equation.",
    read(
      "Slices of a cone",
      m`Slice a double cone with a flat plane and the edge of the cut is one of three curves (apart from a few degenerate cases): an **ellipse** (a circle is a special one), a **parabola**, or a **hyperbola**. These **conic sections** were studied by the ancient Greeks for their geometry, and turned out to describe the orbits of planets, the paths of projectiles, the shape of satellite dishes and the beams of car headlights.

Each conic also has a definition in terms of distances in the plane, which is what lets us write its equation. We start with the parabola, which you've met as the graph of a quadratic, now seen from a new angle.`,
    ),
    read(
      "Focus and directrix",
      m`**Definition.** A **parabola** is the set of points that are the same distance from a fixed point $F$ (the **focus**) and a fixed line $\ell$ (the **directrix**).

Put the vertex at the origin, the focus at $(0, p)$ and the directrix at $y = -p$. A point $(x, y)$ is on the parabola when its distance to the focus equals its distance to the line:
$$\sqrt{x^2 + (y - p)^2} = |y + p|.$$
Squaring and simplifying gives
$$x^2 = 4py.$$
If $p > 0$ it opens upward; if $p < 0$, downward. Swapping the roles of $x$ and $y$, $y^2 = 4px$ opens right ($p > 0$) or left ($p < 0$), with focus $(p, 0)$ and directrix $x = -p$.

To find the focus from an equation, match it to the form: $x^2 = 12y$ means $4p = 12$, so $p = 3$: focus $(0, 3)$, directrix $y = -3$.`,
    ),
    read(
      "Why the focus matters",
      m`The **reflection property**: a ray travelling parallel to the parabola's axis bounces off the curve straight through the focus. Run it backwards and light leaving the focus reflects out in a beam parallel to the axis.

That's why satellite dishes and radio telescopes are paraboloids, with the receiver at the focus (collecting faint parallel signals into one point), and why headlights and torches put the bulb at the focus.

The **latus rectum** is the chord through the focus perpendicular to the axis; its length is $|4p|$. It tells you how wide the parabola is at the focus, and is handy for a quick sketch: from the focus, go $2|p|$ left and right.`,
    ),
    graph(
      "Move the focus",
      m`The parabola $x^2 = 4py$ (teal) with its directrix $y = -p$ (grey). The focus is at $(0, p)$; drag $p$ through zero to flip it.`,
      {
        fns: [{ expr: "x^2/(4*m)" }, { expr: "-m", color: "#b9b5ab" }],
        params: [{ name: "m", value: 1, min: -3, max: 3 }],
        x: [-8, 8],
        y: [-5, 5],
      },
      m`The slider $m$ is $p$. Small $|p|$ makes a narrow parabola, since the focus is close to the vertex.`,
    ),
    example(
      "From the equation",
      m`Find the focus and directrix of $y^2 = -8x$.`,
      m`It has the form $y^2 = 4px$ with $4p = -8$, so $p = -2$.`,
      m`It opens left. Focus $(-2, 0)$; directrix $x = 2$.`,
    ),
    practice(
      num(
        m`The focus of $x^2 = 20y$ is $(0, p)$. What is $p$?`,
        5,
        m`$4p = 20$.`,
      ),
      choose(
        m`Which way does $y^2 = 6x$ open?`,
        [m`up`, m`down`, m`left`, m`right`],
        3,
        m`$y^2 = 4px$ with $p > 0$.`,
      ),
      num(
        m`A parabola has vertex at the origin and directrix $y = 4$. Its equation is $x^2 = ky$. What is $k$?`,
        -16,
        m`Directrix $y = -p = 4$, so $p = -4$ and $x^2 = -16y$.`,
      ),
    ),
    quiz(
      num(m`Length of the latus rectum of $x^2 = 10y$?`, 10, m`$|4p| = 10$.`),
      choose(
        m`Every point of a parabola is equidistant from…`,
        [
          m`two foci`,
          m`the focus and the directrix`,
          m`the vertex and the focus`,
          m`the axes`,
        ],
        1,
        m`That's the definition.`,
      ),
      num(
        m`The directrix of $y^2 = 12x$ is $x = ?$`,
        -3,
        m`$p = 3$, directrix $x = -3$.`,
      ),
      choose(
        m`Where should a dish's receiver go to catch signals arriving parallel to its axis?`,
        [
          m`at the vertex`,
          m`at the focus`,
          m`on the directrix`,
          m`anywhere on the axis`,
        ],
        1,
        m`The reflection property.`,
      ),
    ),
  ),

  lesson(
    "ellipses-hyperbolas",
    "Ellipses and hyperbolas",
    "Graph ellipses and hyperbolas from their equations, and find their vertices, foci and asymptotes.",
    read(
      "Ellipses",
      m`**Definition.** An **ellipse** is the set of points whose distances from two fixed points (the **foci**) add up to a constant. Pin the ends of a loop of string at two points, pull it tight with a pencil, and draw: you get an ellipse.

With foci $(\pm c, 0)$ and the constant sum $2a$, the equation works out to
$$\frac{x^2}{a^2} + \frac{y^2}{b^2} = 1, \qquad a > b > 0, \qquad c^2 = a^2 - b^2.$$
- The **vertices** $(\pm a, 0)$ are the ends of the **major axis** (length $2a$).
- $(0, \pm b)$ are the ends of the **minor axis** (length $2b$).
- If the larger denominator is under $y^2$, the ellipse is vertical, with foci on the $y$-axis.

The **eccentricity** $e = \tfrac ca$, between 0 and 1, measures how stretched it is: near 0 it's almost a circle ($a = b$ gives a circle, with both foci at the centre), near 1 it's long and thin. The planets move in ellipses with the Sun at one focus; Earth's orbit has $e \approx 0.017$, almost circular.`,
    ),
    read(
      "Hyperbolas",
      m`**Definition.** A **hyperbola** is the set of points whose distances from two foci **differ** by a constant.

With foci $(\pm c, 0)$ and constant difference $2a$:
$$\frac{x^2}{a^2} - \frac{y^2}{b^2} = 1, \qquad c^2 = a^2 + b^2.$$
(Note the **plus** here, where the ellipse had a minus.) It has two separate **branches**, with **vertices** $(\pm a, 0)$. If the minus sign is in front of the $x^2$ term instead, $\tfrac{y^2}{a^2} - \tfrac{x^2}{b^2} = 1$, the branches open up and down.

Far from the centre, the branches approach the **asymptotes**
$$y = \pm\frac ba x.$$
To sketch: draw the **central box** through $(\pm a, 0)$ and $(0, \pm b)$, extend its diagonals as the asymptotes, and draw each branch from its vertex bending towards them.

Hyperbolas appear in navigation (LORAN located ships from the difference in arrival times of two radio signals, which places them on a hyperbola) and as the paths of comets that pass the Sun once and never return.`,
    ),
    read(
      "Telling them apart",
      m`From the equation, with $x^2$ and $y^2$ terms on one side and 1 on the other:
- both squared terms **added**, with different denominators: an **ellipse**; same denominators: a **circle**;
- the squared terms **subtracted**: a **hyperbola**, opening along the axis of the positive term;
- only **one** variable squared: a **parabola**.

Finding the foci is where people mix up the formulas. A memory aid: in an ellipse the foci are **inside**, so $c$ is less than $a$ and $c^2 = a^2 - b^2$. In a hyperbola the foci are **beyond** the vertices, so $c$ is bigger than $a$ and $c^2 = a^2 + b^2$.`,
    ),
    graph(
      "Ellipse and hyperbola",
      m`Teal: the ellipse $\dfrac{x^2}{a^2} + \dfrac{y^2}{b^2} = 1$. Purple: the hyperbola $\dfrac{x^2}{a^2} - \dfrac{y^2}{b^2} = 1$, with its asymptotes $y = \pm\tfrac ba x$ in grey. They share the same central box.`,
      {
        fns: [
          { expr: "x^2/a^2 + y^2/b^2 = 1", kind: "xy" },
          { expr: "x^2/a^2 - y^2/b^2 = 1", kind: "xy", color: "#8a6fc0" },
          { expr: "b*x/a", color: "#b9b5ab" },
          { expr: "-b*x/a", color: "#b9b5ab" },
        ],
        params: [
          { name: "a", value: 3, min: 1, max: 5 },
          { name: "b", value: 2, min: 1, max: 4 },
        ],
        x: [-9, 9],
        y: [-5.6, 5.6],
      },
    ),
    example(
      "All the features of an ellipse",
      m`Find the vertices and foci of $9x^2 + 25y^2 = 225$.`,
      m`Divide by 225: $\dfrac{x^2}{25} + \dfrac{y^2}{9} = 1$, so $a = 5$, $b = 3$ (horizontal).`,
      m`Vertices $(\pm5, 0)$; minor-axis ends $(0, \pm3)$.`,
      m`$c^2 = 25 - 9 = 16$, so the foci are $(\pm4, 0)$.`,
    ),
    example(
      "A hyperbola's asymptotes",
      m`Find the vertices, foci and asymptotes of $\dfrac{y^2}{16} - \dfrac{x^2}{9} = 1$.`,
      m`The positive term is $y^2$: the branches open up and down, with $a = 4$, $b = 3$.`,
      m`Vertices $(0, \pm4)$. $c^2 = 16 + 9 = 25$, so foci $(0, \pm5)$.`,
      m`Asymptotes $y = \pm\tfrac43x$ (for a vertical hyperbola, $y = \pm\tfrac ab x$).`,
    ),
    practice(
      num(
        m`The foci of $\dfrac{x^2}{169} + \dfrac{y^2}{25} = 1$ are $(\pm c, 0)$. What is $c$?`,
        12,
        m`$c^2 = 169 - 25 = 144$.`,
      ),
      num(
        m`The foci of $\dfrac{x^2}{9} - \dfrac{y^2}{16} = 1$ are $(\pm c, 0)$. What is $c$?`,
        5,
        m`$c^2 = 9 + 16 = 25$.`,
      ),
      choose(
        m`$4x^2 - y^2 = 4$ is…`,
        [m`an ellipse`, m`a circle`, m`a hyperbola`, m`a parabola`],
        2,
        m`$x^2 - \tfrac{y^2}{4} = 1$: subtracted squares.`,
      ),
      num(
        m`The asymptotes of $\dfrac{x^2}{4} - \dfrac{y^2}{36} = 1$ have slopes $\pm k$. What is $k$?`,
        3,
        m`$\tfrac ba = \tfrac62$.`,
      ),
    ),
    quiz(
      num(
        m`The length of the major axis of $\dfrac{x^2}{16} + \dfrac{y^2}{49} = 1$?`,
        14,
        m`The larger denominator is 49, so $a = 7$.`,
      ),
      choose(
        m`An ellipse with eccentricity close to 0 looks like…`,
        [m`a circle`, m`a long thin oval`, m`a parabola`, m`two lines`],
        0,
        m`$c$ is small, so the foci are near the centre.`,
      ),
      choose(
        m`$\dfrac{y^2}{9} - \dfrac{x^2}{4} = 1$ opens…`,
        [m`left and right`, m`up and down`, m`only upward`, m`it's an ellipse`],
        1,
        m`The positive term is $y^2$.`,
      ),
      num(
        m`An ellipse has vertices $(\pm10, 0)$ and foci $(\pm6, 0)$. What is $b$?`,
        8,
        m`$b^2 = a^2 - c^2 = 64$.`,
      ),
    ),
  ),

  lesson(
    "shifted-conics",
    "Shifted conics",
    "Complete the square to put a conic in standard form and find its centre or vertex.",
    read(
      "Moving the centre",
      m`Everything so far had its centre (or vertex) at the origin. Shifting works exactly as for functions: replacing $x$ by $x - h$ and $y$ by $y - k$ moves the graph $h$ right and $k$ up.

So
$$\frac{(x - h)^2}{a^2} + \frac{(y - k)^2}{b^2} = 1$$
is an ellipse with **centre** $(h, k)$, and every other feature moves with it: the vertices are $(h \pm a, k)$ and the foci $(h \pm c, k)$. Likewise $\dfrac{(x - h)^2}{a^2} - \dfrac{(y - k)^2}{b^2} = 1$ is a hyperbola centred at $(h, k)$ with asymptotes $y - k = \pm\tfrac ba(x - h)$, and $(x - h)^2 = 4p(y - k)$ is a parabola with vertex $(h, k)$.`,
    ),
    read(
      "Completing the square",
      m`A shifted conic usually arrives expanded, in the **general form**
$$Ax^2 + Cy^2 + Dx + Ey + F = 0.$$
To identify it and find its centre, **complete the square** in $x$ and in $y$, just as we did for circles in chapter 1.

Take $9x^2 + 4y^2 - 72x + 8y + 112 = 0$:
1. Group: $9(x^2 - 8x) + 4(y^2 + 2y) = -112$.
2. Complete each square, adding the **same amounts** to the right side: $9(x^2 - 8x + 16) + 4(y^2 + 2y + 1) = -112 + 144 + 4$.
3. So $9(x - 4)^2 + 4(y + 1)^2 = 36$, and dividing by 36:
$$\frac{(x - 4)^2}{4} + \frac{(y + 1)^2}{9} = 1.$$
A vertical ellipse centred at $(4, -1)$, with $a = 3$ and $b = 2$.

The coefficient factored out of each bracket is the most common source of mistakes: adding 16 inside $9(\ldots)$ really adds $144$.`,
    ),
    read(
      "Identifying from the coefficients",
      m`Before doing any algebra, the signs of $A$ and $C$ in $Ax^2 + Cy^2 + Dx + Ey + F = 0$ tell you what to expect:
- $A$ and $C$ have the **same sign**: an **ellipse** (a circle if $A = C$);
- **opposite signs**: a **hyperbola**;
- one of them **zero**: a **parabola**.

Occasionally the result is **degenerate**: completing the square might give a right side of 0 (a single point, or a pair of crossing lines for the hyperbola) or a negative number (no graph at all, as in $x^2 + y^2 = -1$). These correspond to slicing the cone through its tip.

With an $xy$ term as well, the conic is **rotated**; the same three types occur, and rotating the axes removes the $xy$ term. That's a topic for later.`,
    ),
    graph(
      "A shifted ellipse",
      m`$\dfrac{(x - h)^2}{9} + \dfrac{(y - k)^2}{4} = 1$, an ellipse with $a = 3$ and $b = 2$, centred at $(h, k)$.`,
      {
        fns: [{ expr: "(x - h)^2/9 + (y - k)^2/4 = 1", kind: "xy" }],
        params: [
          { name: "h", value: 2, min: -5, max: 5 },
          { name: "k", value: -1, min: -3, max: 3 },
        ],
        x: [-9, 9],
        y: [-5.6, 5.6],
      },
    ),
    example(
      "Identify a shifted conic",
      m`Identify $x^2 - 4y^2 - 2x - 16y - 19 = 0$ and find its centre.`,
      m`$A = 1$ and $C = -4$ have opposite signs: a hyperbola.`,
      m`Group and complete: $(x^2 - 2x + 1) - 4(y^2 + 4y + 4) = 19 + 1 - 16 = 4$.`,
      m`So $\dfrac{(x - 1)^2}{4} - (y + 2)^2 = 1$: centre $(1, -2)$, opening left and right.`,
    ),
    practice(
      choose(
        m`$3x^2 + 5y^2 - 6x + 10y = 7$ is…`,
        [m`an ellipse`, m`a hyperbola`, m`a parabola`, m`a circle`],
        0,
        m`$A$ and $C$ both positive and unequal.`,
      ),
      num(
        m`The centre of $\dfrac{(x + 3)^2}{16} + \dfrac{(y - 2)^2}{9} = 1$ has $x$-coordinate…`,
        -3,
        m`$x + 3 = x - (-3)$.`,
      ),
      num(
        m`$y^2 - 6y - 8x + 1 = 0$ is a parabola. What is the $x$-coordinate of its vertex?`,
        -1,
        m`$(y - 3)^2 = 8x + 8 = 8(x + 1)$: vertex $(-1, 3)$.`,
      ),
    ),
    quiz(
      choose(
        m`$x^2 - y^2 + 4x = 0$ is…`,
        [m`an ellipse`, m`a hyperbola`, m`a parabola`, m`a circle`],
        1,
        m`Opposite signs on the squares.`,
      ),
      num(
        m`Completing the square in $x^2 + 6x$ means adding what?`,
        9,
        m`$\left(\tfrac62\right)^2$.`,
      ),
      num(
        m`$4x^2 + y^2 - 8x + 4y + 4 = 0$ is an ellipse. Its centre has $y$-coordinate…`,
        -2,
        m`$4(x - 1)^2 + (y + 2)^2 = 4$: centre $(1, -2)$.`,
      ),
      choose(
        m`$x^2 + y^2 + 2x + 5 = 0$ is…`,
        [
          m`a circle of radius 2`,
          m`a single point`,
          m`no graph at all`,
          m`a hyperbola`,
        ],
        2,
        m`$(x + 1)^2 + y^2 = -4$: impossible.`,
      ),
    ),
  ),

  chapterTest(
    "test-conics",
    "Chapter 10 test",
    m`Ten questions on chapter 10: parabolas, ellipses, hyperbolas and shifted conics.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    num(
      m`The focus of $x^2 = -12y$ is $(0, p)$. What is $p$?`,
      -3,
      m`$4p = -12$.`,
    ),
    num(m`The directrix of $y^2 = 2x$ is $x = ?$`, -0.5, m`$p = \tfrac12$.`),
    choose(
      m`$\dfrac{x^2}{25} + \dfrac{y^2}{25} = 1$ is…`,
      [
        m`an ellipse with foci on the $x$-axis`,
        m`a circle`,
        m`a hyperbola`,
        m`a parabola`,
      ],
      1,
      m`Equal denominators: a circle of radius 5.`,
    ),
    num(
      m`Foci of $\dfrac{x^2}{36} + \dfrac{y^2}{20} = 1$ are $(\pm c, 0)$. $c = ?$`,
      4,
      m`$c^2 = 36 - 20$.`,
    ),
    num(
      m`The vertices of $\dfrac{x^2}{49} - \dfrac{y^2}{9} = 1$ are $(\pm a, 0)$. $a = ?$`,
      7,
      m`$a^2 = 49$.`,
    ),
    num(
      m`Foci of $\dfrac{y^2}{5} - \dfrac{x^2}{4} = 1$ are $(0, \pm c)$. $c = ?$`,
      3,
      m`$c^2 = 5 + 4$.`,
    ),
    num(
      m`Asymptotes of $\dfrac{x^2}{16} - \dfrac{y^2}{4} = 1$ have slopes $\pm k$. $k = ?$`,
      0.5,
      m`$\tfrac ba = \tfrac24$.`,
    ),
    choose(
      m`$2x^2 + 2y^2 - 8x = 0$ is…`,
      [
        m`a circle`,
        m`an ellipse that isn't a circle`,
        m`a hyperbola`,
        m`a parabola`,
      ],
      0,
      m`$A = C$: $(x - 2)^2 + y^2 = 4$.`,
    ),
    num(
      m`$\dfrac{(x - 5)^2}{9} - \dfrac{(y + 1)^2}{16} = 1$: the centre's $x$-coordinate?`,
      5,
      m`Centre $(5, -1)$.`,
    ),
    num(
      m`$x^2 + 4x - 4y = 0$ is a parabola. The vertex's $y$-coordinate?`,
      -1,
      m`$(x + 2)^2 = 4y + 4 = 4(y + 1)$: vertex $(-2, -1)$.`,
    ),
  ),
);
