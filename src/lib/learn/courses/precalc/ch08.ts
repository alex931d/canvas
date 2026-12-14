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
const deg = Math.PI / 180;

/** Chapter 8: polar coordinates, parametric equations and vectors. */
export const CH8 = chapter(
  "polar-vectors",
  "Polar coordinates, parametric equations and vectors",
  "New ways to describe points and curves (by angle and distance, or as a path in time) and vectors for quantities with a direction.",

  lesson(
    "polar",
    "Polar coordinates and polar graphs",
    "Convert between polar and rectangular coordinates, and graph polar equations such as circles, cardioids and roses.",
    read(
      "Angle and distance",
      m`Rectangular coordinates locate a point by going across and up. **Polar coordinates** locate it the way a radar does: turn through an angle $\theta$ from the positive $x$-axis, then go out a distance $r$. The point is written $(r, \theta)$, and the origin is called the **pole**.

Unlike rectangular coordinates, one point has **many** polar names: adding $2\pi$ to $\theta$ changes nothing, so $\left(2, \tfrac\pi3\right)$ and $\left(2, \tfrac{7\pi}3\right)$ are the same point. We also allow **negative** $r$, meaning "go backwards": $(-2, \theta)$ is the same as $(2, \theta + \pi)$.

Converting uses the right triangle from the origin to the point:
$$x = r\cos\theta, \qquad y = r\sin\theta \qquad\text{and}\qquad r^2 = x^2 + y^2, \qquad \tan\theta = \frac yx.$$
Going from rectangular to polar, check the quadrant: $\tan\theta = \tfrac{y}{x}$ gives the same value for $(1, 1)$ and $(-1, -1)$, which are at $\tfrac\pi4$ and $\tfrac{5\pi}4$.`,
    ),
    read(
      "Polar equations",
      m`A polar equation relates $r$ and $\theta$, and its graph is every point with some polar name that satisfies it. Some shapes are much simpler this way:
- $r = 3$ is the circle of radius 3 about the pole (in rectangular form, $x^2 + y^2 = 9$);
- $\theta = \tfrac\pi4$ is the line through the pole at $45^\circ$;
- $r = 2\sin\theta$ is a circle through the pole. To see why, multiply by $r$: $r^2 = 2r\sin\theta$, that is $x^2 + y^2 = 2y$, or $x^2 + (y - 1)^2 = 1$.

That "multiply by $r$" trick converts many polar equations; going the other way, substitute $x = r\cos\theta$ and $y = r\sin\theta$. The line $y = 3$ becomes $r\sin\theta = 3$, or $r = 3\csc\theta$: here the rectangular form is the simpler one.`,
    ),
    read(
      "A gallery of polar curves",
      m`To sketch $r = f(\theta)$, think of a searchlight sweeping around: as $\theta$ turns, the distance $r$ tells you how far the beam reaches. Tabulate $r$ at the special angles, or watch it grow and shrink. Symmetry helps: if replacing $\theta$ by $-\theta$ leaves the equation unchanged (as with anything in $\cos\theta$), the graph is symmetric about the $x$-axis.

Families worth recognising:
- **Cardioids** $r = a(1 \pm \cos\theta)$ or $a(1 \pm \sin\theta)$: heart-shaped, with a cusp at the pole.
- **Limaçons** $r = a + b\cos\theta$: an inner loop when $|a| < |b|$, a dimple when $|a|$ is a little bigger.
- **Roses** $r = a\cos n\theta$: $n$ petals if $n$ is odd, $2n$ if $n$ is even.
- **Spirals** $r = a\theta$: winding outward forever.

Many of these would be nearly impossible to write as $y = f(x)$, which is why polar coordinates are worth having.`,
    ),
    graph(
      "Roses and limaçons",
      m`Teal: the rose $r = \cos(n\theta)$. Purple: the limaçon $r = a + \cos\theta$. Try whole numbers of petals, $n = 2, 3, 4, 5$, and slide $a$ through 1 to see the inner loop shrink to the cardioid's cusp.`,
      {
        fns: [
          { expr: "cos(n*t)", kind: "polar", t: [0, 6.2832] },
          {
            expr: "a + cos(t)",
            kind: "polar",
            t: [0, 6.2832],
            color: "#8a6fc0",
          },
        ],
        params: [
          { name: "n", value: 3, min: 1, max: 6 },
          { name: "a", value: 0.5, min: 0, max: 2 },
        ],
        x: [-3.2, 3.2],
        y: [-2, 2],
      },
      m`At $n = 3$ there are three petals; at $n = 2$, four. An even $n$ traces each petal once going around; an odd $n$ goes over each petal twice.`,
    ),
    example(
      "Convert a point both ways",
      m`Convert $\left(4, \tfrac{5\pi}{6}\right)$ to rectangular, and $(-1, -\sqrt3)$ to polar.`,
      m`$x = 4\cos\tfrac{5\pi}6 = -2\sqrt3$, $y = 4\sin\tfrac{5\pi}6 = 2$: the point $(-2\sqrt3, 2)$.`,
      m`For $(-1, -\sqrt3)$: $r = \sqrt{1 + 3} = 2$, and $\tan\theta = \sqrt3$ in quadrant III, so $\theta = \tfrac{4\pi}3$: $\left(2, \tfrac{4\pi}{3}\right)$.`,
    ),
    practice(
      num(
        m`The point $\left(6, \tfrac\pi3\right)$ in rectangular form has $x = ?$`,
        3,
        m`$6\cos\tfrac\pi3 = 3$.`,
      ),
      num(
        m`$(5, -5)$ in polar form has $r = ?$ (decimal)`,
        Math.sqrt(50),
        m`$\sqrt{50} \approx 7.071$.`,
        { tol: 0.002 },
      ),
      choose(
        m`The polar equation $r = 4\cos\theta$ is…`,
        [m`a circle through the pole`, m`a line`, m`a cardioid`, m`a rose`],
        0,
        m`$r^2 = 4r\cos\theta$, so $x^2 + y^2 = 4x$: centre $(2, 0)$, radius 2.`,
      ),
      num(
        m`How many petals does $r = \sin 4\theta$ have?`,
        8,
        m`$n = 4$ is even: $2n = 8$.`,
      ),
    ),
    quiz(
      choose(
        m`Which is another name for $\left(3, \tfrac\pi4\right)$?`,
        [
          m`$\left(-3, \tfrac{5\pi}4\right)$`,
          m`$\left(3, -\tfrac\pi4\right)$`,
          m`$\left(-3, \tfrac\pi4\right)$`,
          m`$\left(3, \tfrac{5\pi}4\right)$`,
        ],
        0,
        m`Negative $r$ with $\theta + \pi$.`,
      ),
      choose(
        m`$x^2 + y^2 = 25$ in polar form is…`,
        [m`$r = 5$`, m`$r = 25$`, m`$\theta = 5$`, m`$r = 5\cos\theta$`],
        0,
        m`$r^2 = 25$.`,
      ),
      num(
        m`How many petals does $r = 2\cos 5\theta$ have?`,
        5,
        m`Odd $n$: $n$ petals.`,
      ),
      num(
        m`$\left(2, \tfrac{3\pi}2\right)$ in rectangular form has $y = ?$`,
        -2,
        m`$2\sin\tfrac{3\pi}2 = -2$.`,
      ),
    ),
  ),

  lesson(
    "parametric",
    "Plane curves and parametric equations",
    "Describe a curve by parametric equations, eliminate the parameter, and model motion.",
    read(
      "Curves as paths",
      m`So far a curve has been a relationship between $x$ and $y$. Another view: a curve is the **path** of a moving point, with both coordinates depending on time. **Parametric equations**
$$x = f(t), \qquad y = g(t)$$
give the point's position at each value of the **parameter** $t$. As $t$ runs through an interval, the point traces out a **plane curve**, and the parametrization also tells you the **direction** of travel and **when** each point is reached, which the plain equation can't.

For example, $x = \cos t$, $y = \sin t$ for $0 \le t \le 2\pi$ traces the unit circle once, anticlockwise, starting at $(1, 0)$. And $x = \cos 2t$, $y = \sin 2t$ traces the **same** circle twice as fast. Different parametrizations, same curve.`,
    ),
    read(
      "Eliminating the parameter",
      m`To find the ordinary equation of a parametric curve, **eliminate** $t$:
- solve one equation for $t$ and substitute into the other: $x = 2t + 1$, $y = t^2$ gives $t = \tfrac{x - 1}{2}$, so $y = \tfrac{(x - 1)^2}4$, a parabola;
- or use an identity: $x = 3\cos t$, $y = 2\sin t$ gives $\left(\tfrac x3\right)^2 + \left(\tfrac y2\right)^2 = \cos^2 t + \sin^2 t = 1$, an **ellipse**.

Watch for restrictions the parameter imposes. $x = t^2$, $y = t^4$ gives $y = x^2$, but only the right half, since $x = t^2 \ge 0$.

Going the other way, any function $y = F(x)$ can be parametrized as $x = t$, $y = F(t)$, and a line through $(x_0, y_0)$ in direction $(a, b)$ is $x = x_0 + at$, $y = y_0 + bt$.`,
    ),
    read(
      "Motion",
      m`Parametric equations are the natural language of motion. A projectile launched from the ground at speed $v_0$ and angle $\alpha$ (ignoring air resistance) moves at constant speed $v_0\cos\alpha$ horizontally while gravity pulls it down:
$$x = (v_0\cos\alpha)t, \qquad y = (v_0\sin\alpha)t - \tfrac12gt^2.$$
Eliminating $t$ shows the path is a parabola, but the parametric form answers more questions directly: it lands when $y = 0$, at $t = \dfrac{2v_0\sin\alpha}{g}$, and the range is the $x$ at that time,
$$R = \frac{v_0^2\sin 2\alpha}{g},$$
which is biggest when $\sin 2\alpha = 1$: launch at $45^\circ$.

Curves traced by points on rolling wheels, like the **cycloid** $x = a(t - \sin t)$, $y = a(1 - \cos t)$, are classic examples that would be awkward to write any other way.`,
    ),
    graph(
      "Launch a projectile",
      m`The path $x = (v\cos\alpha)t$, $y = (v\sin\alpha)t - 4.9t^2$ for the first 4 seconds, with speed $v$ (m/s) as slider $m$ and angle $\alpha$ (radians) as slider $a$. Below $y = 0$ it has hit the ground.`,
      {
        fns: [
          {
            expr: "m*cos(a)*t",
            expr2: "m*sin(a)*t - 4.9*t^2",
            kind: "param",
            t: [0, 4],
          },
        ],
        params: [
          { name: "m", value: 18, min: 5, max: 25 },
          { name: "a", value: 0.785, min: 0.1, max: 1.5 },
        ],
        x: [0, 70],
        y: [-5, 30],
      },
      m`Try angles either side of $0.785$ ($45^\circ$), say $0.6$ and $0.97$: they land in the same spot, because $\sin 2\alpha$ is the same.`,
    ),
    example(
      "Eliminate and describe",
      m`Describe the curve $x = 1 + 2\cos t$, $y = -3 + 2\sin t$, $0 \le t \le 2\pi$.`,
      m`$\cos t = \tfrac{x - 1}2$ and $\sin t = \tfrac{y + 3}2$.`,
      m`Square and add: $(x - 1)^2 + (y + 3)^2 = 4$.`,
      m`A circle with centre $(1, -3)$ and radius 2, traced once anticlockwise.`,
    ),
    practice(
      expr(
        m`Eliminate the parameter: $x = t + 2$, $y = 3t - 1$. Write $y = \ldots$`,
        "3x - 7",
        m`$t = x - 2$, so $y = 3(x - 2) - 1$.`,
      ),
      choose(
        m`$x = 4\cos t$, $y = 4\sin t$ is…`,
        [
          m`a circle of radius 4`,
          m`an ellipse with unequal axes`,
          m`a line`,
          m`a parabola`,
        ],
        0,
        m`$x^2 + y^2 = 16$.`,
      ),
      num(
        m`A ball is launched at 20 m/s and $30^\circ$ ($g = 9.8$). How far does it travel? (m, 2 decimal places)`,
        (400 * Math.sin(60 * deg)) / 9.8,
        m`$\dfrac{400\sin60^\circ}{9.8} \approx 35.35$.`,
        { tol: 0.006 },
      ),
    ),
    quiz(
      expr(
        m`Eliminate the parameter: $x = \sqrt t$, $y = t + 1$. Write $y = \ldots$ (for $x \ge 0$).`,
        "x^2 + 1",
        m`$t = x^2$.`,
        { domain: [0, 3] },
      ),
      choose(
        m`$x = \cos t$, $y = \sin t$ and $x = \sin t$, $y = \cos t$, for $0 \le t \le 2\pi$, trace…`,
        [
          m`different curves`,
          m`the same circle in opposite directions`,
          m`the same circle in the same direction`,
        ],
        1,
        m`Both are the unit circle; the second starts at $(0, 1)$ and goes clockwise.`,
      ),
      num(
        m`At what time does $y = 30t - 5t^2$ return to 0 (after $t = 0$)?`,
        6,
        m`$5t(6 - t) = 0$.`,
      ),
      choose(
        m`$x = 2\cos t$, $y = \sin t$ is…`,
        [m`a circle`, m`an ellipse`, m`a hyperbola`, m`a line segment`],
        1,
        m`$\tfrac{x^2}{4} + y^2 = 1$.`,
      ),
    ),
  ),

  lesson(
    "vectors",
    "Vectors and the dot product",
    "Work with vectors in components, find magnitudes and directions, and use the dot product for angles and projections.",
    read(
      "What a vector is",
      m`Some quantities have only a size: temperature, mass, time. Others also have a **direction**: velocity, force, displacement. These are **vectors**, drawn as arrows whose length is the magnitude and whose direction is the direction. Two arrows with the same length and direction represent the same vector, wherever they're drawn.

In the plane, a vector is described by its **components**: how far it goes across and up, $\mathbf v = \langle a, b\rangle$. The vector from $P(x_1, y_1)$ to $Q(x_2, y_2)$ is $\langle x_2 - x_1, y_2 - y_1\rangle$.

Its **magnitude** (length) is $|\mathbf v| = \sqrt{a^2 + b^2}$, and if it makes angle $\theta$ with the positive $x$-axis, then $\mathbf v = \langle|\mathbf v|\cos\theta, |\mathbf v|\sin\theta\rangle$. A **unit vector** has length 1; dividing any non-zero vector by its length gives the unit vector in its direction. The standard ones are $\mathbf i = \langle1, 0\rangle$ and $\mathbf j = \langle0, 1\rangle$, so $\langle a, b\rangle = a\mathbf i + b\mathbf j$.`,
    ),
    read(
      "Adding and scaling",
      m`**Adding** vectors means following one, then the other: tip to tail. In components, add the matching parts:
$$\langle a_1, b_1\rangle + \langle a_2, b_2\rangle = \langle a_1 + a_2, b_1 + b_2\rangle.$$
**Scaling** by a number $c$ stretches the arrow by $|c|$, reversing it if $c < 0$: $c\langle a, b\rangle = \langle ca, cb\rangle$.

This is exactly how forces and velocities combine. A plane heading east at 300 km/h in a wind blowing north at 40 km/h actually moves with velocity $\langle300, 40\rangle$: a ground speed of $\sqrt{300^2 + 40^2} \approx 302.7$ km/h, on a heading $\tan^{-1}\tfrac{40}{300} \approx 7.6^\circ$ north of east.

When several forces act on an object at rest (in **equilibrium**), they add to the zero vector: that gives equations for any unknown forces, such as tensions in cables.`,
    ),
    read(
      "The dot product",
      m`The **dot product** of two vectors is a **number**:
$$\langle a_1, b_1\rangle \cdot \langle a_2, b_2\rangle = a_1a_2 + b_1b_2.$$
It's easy to compute, and the law of cosines shows what it means geometrically: if $\theta$ is the angle between $\mathbf u$ and $\mathbf v$, then
$$\mathbf u \cdot \mathbf v = |\mathbf u||\mathbf v|\cos\theta.$$

So the dot product finds angles: $\cos\theta = \dfrac{\mathbf u\cdot\mathbf v}{|\mathbf u||\mathbf v|}$. In particular, two non-zero vectors are **perpendicular** (orthogonal) exactly when $\mathbf u\cdot\mathbf v = 0$.

The **component** of $\mathbf u$ along $\mathbf v$ is $\dfrac{\mathbf u\cdot\mathbf v}{|\mathbf v|}$: how much of $\mathbf u$ points in $\mathbf v$'s direction. In physics, the **work** done by a constant force $\mathbf F$ moving an object along $\mathbf D$ is $W = \mathbf F\cdot\mathbf D$: only the part of the force along the motion does work.`,
    ),
    graph(
      "Adding vectors",
      m`Teal: $\mathbf u = \langle 2, 1\rangle$. Purple: $\mathbf v = \langle a, b\rangle$, drawn from the tip of $\mathbf u$. Grey: the sum $\mathbf u + \mathbf v$, from the origin.`,
      {
        fns: [
          { expr: "2*t", expr2: "t", kind: "param", t: [0, 1] },
          {
            expr: "2 + a*t",
            expr2: "1 + b*t",
            kind: "param",
            t: [0, 1],
            color: "#8a6fc0",
          },
          {
            expr: "(2 + a)*t",
            expr2: "(1 + b)*t",
            kind: "param",
            t: [0, 1],
            color: "#b9b5ab",
          },
        ],
        params: [
          { name: "a", value: 1, min: -4, max: 4 },
          { name: "b", value: 2, min: -4, max: 4 },
        ],
        x: [-6, 8],
        y: [-4, 5],
      },
    ),
    example(
      "The angle between two vectors",
      m`Find the angle between $\mathbf u = \langle 3, 4\rangle$ and $\mathbf v = \langle 5, -12\rangle$.`,
      m`$\mathbf u\cdot\mathbf v = 15 - 48 = -33$. $|\mathbf u| = 5$, $|\mathbf v| = 13$.`,
      m`$\cos\theta = \dfrac{-33}{65} \approx -0.5077$.`,
      m`$\theta = \cos^{-1}(-0.5077) \approx 120.5^\circ$.`,
    ),
    practice(
      num(m`What is $|\langle 6, -8\rangle|$?`, 10, m`$\sqrt{36 + 64}$.`),
      num(
        m`$\mathbf u = \langle 2, -1\rangle$, $\mathbf v = \langle 3, 4\rangle$. What is $\mathbf u\cdot\mathbf v$?`,
        2,
        m`$6 - 4 = 2$.`,
      ),
      choose(
        m`Which vector is perpendicular to $\langle 2, 5\rangle$?`,
        [
          m`$\langle 5, -2\rangle$`,
          m`$\langle 2, -5\rangle$`,
          m`$\langle 5, 2\rangle$`,
          m`$\langle -2, -5\rangle$`,
        ],
        0,
        m`$10 - 10 = 0$.`,
      ),
      num(
        m`A force of 50 N pulls at $30^\circ$ above horizontal. Its horizontal component? (N, 2 decimal places)`,
        50 * Math.cos(30 * deg),
        m`$50\cos30^\circ \approx 43.30$.`,
        { tol: 0.006, unit: "N" },
      ),
    ),
    quiz(
      choose(
        m`The vector from $P(1, 2)$ to $Q(4, -2)$ is…`,
        [
          m`$\langle 3, -4\rangle$`,
          m`$\langle -3, 4\rangle$`,
          m`$\langle 5, 0\rangle$`,
          m`$\langle 4, -2\rangle$`,
        ],
        0,
        m`$\langle 4 - 1, -2 - 2\rangle$.`,
      ),
      num(
        m`$2\langle 1, 3\rangle - \langle 4, 1\rangle$ has first component…`,
        -2,
        m`$\langle 2 - 4, 6 - 1\rangle = \langle -2, 5\rangle$.`,
      ),
      num(
        m`Angle between $\langle 1, 0\rangle$ and $\langle 1, 1\rangle$, in degrees?`,
        45,
        m`$\cos\theta = \tfrac{1}{\sqrt2}$.`,
        { unit: "°" },
      ),
      num(
        m`Work done by $\mathbf F = \langle 4, 3\rangle$ moving an object along $\mathbf D = \langle 10, 0\rangle$?`,
        40,
        m`$\mathbf F \cdot \mathbf D = 40$.`,
      ),
    ),
  ),

  chapterTest(
    "test-polar-vectors",
    "Chapter 8 test",
    m`Ten questions on chapter 8: polar coordinates and graphs, parametric equations, vectors and the dot product.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    num(
      m`$\left(8, \tfrac{2\pi}3\right)$ in rectangular form has $x = ?$`,
      -4,
      m`$8\cos\tfrac{2\pi}3 = -4$.`,
    ),
    num(
      m`$(-3, 3)$ in polar form, with $r > 0$ and $0 \le \theta < 2\pi$: $\theta = ?$ (decimal)`,
      (3 * Math.PI) / 4,
      m`Quadrant II: $\tfrac{3\pi}4 \approx 2.356$.`,
      { tol: 0.002 },
    ),
    choose(
      m`$r = 6\sin\theta$ in rectangular form is…`,
      [
        m`$x^2 + (y - 3)^2 = 9$`,
        m`$x^2 + y^2 = 6$`,
        m`$y = 6$`,
        m`$(x - 3)^2 + y^2 = 9$`,
      ],
      0,
      m`$x^2 + y^2 = 6y$, then complete the square.`,
    ),
    num(
      m`How many petals does $r = 3\sin 2\theta$ have?`,
      4,
      m`Even $n = 2$: four petals.`,
    ),
    expr(
      m`Eliminate the parameter: $x = 2t$, $y = t^2 - 1$. Write $y = \ldots$`,
      "x^2/4 - 1",
      m`$t = \tfrac x2$.`,
    ),
    choose(
      m`$x = 3 + \cos t$, $y = 1 + \sin t$ is a circle with centre…`,
      [m`$(3, 1)$`, m`$(1, 3)$`, m`$(-3, -1)$`, m`$(0, 0)$`],
      0,
      m`$(x - 3)^2 + (y - 1)^2 = 1$.`,
    ),
    num(m`$|\langle -5, 12\rangle| = ?$`, 13, m`$\sqrt{25 + 144}$.`),
    num(
      m`$\langle 3, -2\rangle \cdot \langle 4, 6\rangle = ?$`,
      0,
      m`$12 - 12 = 0$: they're perpendicular.`,
    ),
    num(
      m`Angle between $\langle 1, \sqrt3\rangle$ and $\langle 1, 0\rangle$, in degrees?`,
      60,
      m`$\cos\theta = \tfrac12$.`,
      { tol: 0.01, unit: "°" },
    ),
    num(
      m`A boat heads north at 12 km/h across a current flowing east at 5 km/h. Its actual speed?`,
      13,
      m`$\sqrt{144 + 25} = 13$ km/h.`,
      { unit: "km/h" },
    ),
  ),
);
