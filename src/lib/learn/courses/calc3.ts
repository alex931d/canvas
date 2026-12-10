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

export const CALC3: Course = {
  id: "calc3",
  title: "Calculus III",
  subject: "Calculus",
  blurb:
    "Calculus in three dimensions: vectors, surfaces, partial derivatives, multiple integrals and vector calculus.",
  level:
    "After Calculus II. You'll need derivatives and integrals in one variable, and parametric curves.",
  icon: "🧊",
  cover: "lavender",
  track: "calc3",
  lessons: [
    lesson(
      "vectors-space",
      "Vectors and the geometry of space",
      "Work with vectors in 3D: dot and cross products, lines and planes.",
      read(
        "Vectors",
        m`A vector $\mathbf v = \langle v_1, v_2, v_3\rangle$ has a length $|\mathbf v| = \sqrt{v_1^2 + v_2^2 + v_3^2}$ and a direction.

The **dot product** $\mathbf u\cdot\mathbf v = u_1v_1 + u_2v_2 + u_3v_3 = |\mathbf u||\mathbf v|\cos\theta$ measures how much they point the same way. Zero means **perpendicular**.

The **cross product** $\mathbf u\times\mathbf v$ is a vector perpendicular to both, with length $|\mathbf u||\mathbf v|\sin\theta$ (the area of the parallelogram they make):
$$\mathbf u\times\mathbf v = \langle u_2v_3 - u_3v_2,\ u_3v_1 - u_1v_3,\ u_1v_2 - u_2v_1\rangle.$$`,
      ),
      read(
        "Lines and planes",
        m`A **line** through point $P_0$ in direction $\mathbf v$: $\mathbf r(t) = P_0 + t\mathbf v$.

A **plane** through $P_0 = (x_0, y_0, z_0)$ with normal $\mathbf n = \langle a, b, c\rangle$:
$$a(x - x_0) + b(y - y_0) + c(z - z_0) = 0.$$
To find a normal from three points, cross two vectors that lie in the plane.`,
      ),
      example(
        "A plane through three points",
        m`Find the plane through $A(1, 0, 0)$, $B(0, 2, 0)$, $C(0, 0, 3)$.`,
        m`$\vec{AB} = \langle -1, 2, 0\rangle$, $\vec{AC} = \langle -1, 0, 3\rangle$.`,
        m`$\mathbf n = \vec{AB}\times\vec{AC} = \langle 2\cdot3 - 0,\ 0 - (-1)(3),\ 0 - (-1)(2)\rangle = \langle 6, 3, 2\rangle$.`,
        m`$6(x - 1) + 3y + 2z = 0$, i.e. $6x + 3y + 2z = 6$. Check $B$: $6 = 6$ ✓.`,
      ),
      practice(
        num(
          m`$\langle 1, 2, 3\rangle\cdot\langle 4, -5, 6\rangle$`,
          12,
          m`$4 - 10 + 18 = 12$.`,
        ),
        num(m`$|\langle 2, -1, 2\rangle|$`, 3, m`$\sqrt{4 + 1 + 4} = 3$.`),
        num(
          m`The $z$-component of $\langle 1, 0, 0\rangle \times \langle 0, 1, 0\rangle$?`,
          1,
          m`$\mathbf i\times\mathbf j = \mathbf k = \langle 0, 0, 1\rangle$.`,
        ),
        num(
          m`Angle between $\langle 1, 1, 0\rangle$ and $\langle 1, 0, 0\rangle$, in degrees.`,
          45,
          m`$\cos\theta = \dfrac{1}{\sqrt2\cdot1}$, so $\theta = 45^\circ$.`,
          { unit: "°" },
        ),
      ),
    ),
    lesson(
      "vector-functions",
      "Vector functions and space curves",
      "Differentiate and integrate vector functions, and find velocity, speed and acceleration.",
      read(
        "Curves as moving points",
        m`A **vector function** $\mathbf r(t) = \langle x(t), y(t), z(t)\rangle$ traces a curve. Differentiate each component:

- **velocity** $\mathbf v = \mathbf r'(t)$, tangent to the path;
- **speed** $|\mathbf r'(t)|$;
- **acceleration** $\mathbf a = \mathbf r''(t)$.

Arc length from $a$ to $b$ is $\displaystyle\int_a^b|\mathbf r'(t)|\,dt$. **Curvature** $\kappa = \dfrac{|\mathbf r'\times\mathbf r''|}{|\mathbf r'|^3}$ measures how sharply it bends: a circle of radius $R$ has $\kappa = \tfrac1R$.`,
      ),
      lab(
        "An orbit is a vector function",
        m`The planet's position $\mathbf r(t)$ traces an ellipse. Its velocity arrow is $\mathbf r'(t)$, always tangent to the path, longest where the planet is closest to the star. Its acceleration points straight at the star.`,
        {
          sim: "orbit",
          params: { star: 1, distance: 1, speed: 0.8 },
          graph: "speed",
        },
        m`Where in the orbit is the speed graph highest? Where is the planet then?`,
      ),
      example(
        "A helix",
        m`$\mathbf r(t) = \langle \cos t, \sin t, t\rangle$. Find its speed and the length of one turn.`,
        m`$\mathbf r'(t) = \langle -\sin t, \cos t, 1\rangle$.`,
        m`Speed $= \sqrt{\sin^2 t + \cos^2 t + 1} = \sqrt2$, constant.`,
        m`One turn is $0 \le t \le 2\pi$: length $2\pi\sqrt2 \approx 8.886$.`,
      ),
      practice(
        num(
          m`$\mathbf r(t) = \langle t^2, 3t, 1\rangle$. What is the speed at $t = 2$?`,
          5,
          m`$\mathbf r' = \langle 2t, 3, 0\rangle = \langle 4, 3, 0\rangle$: speed $5$.`,
        ),
        num(
          m`Curvature of a circle of radius 4?`,
          0.25,
          m`$\kappa = \tfrac1R = \tfrac14$.`,
        ),
        num(
          m`A projectile: $\mathbf r(t) = \langle 10t, 20t - 5t^2\rangle$. Its $y$-acceleration?`,
          -10,
          m`$\mathbf r''(t) = \langle 0, -10\rangle$: gravity.`,
        ),
      ),
    ),
    lesson(
      "several-variables",
      "Functions of several variables",
      "Picture functions of two variables as surfaces and contour maps.",
      read(
        "Surfaces and contour maps",
        m`A function $z = f(x, y)$ gives a height for every point of the plane: its graph is a **surface**. A **level curve** is where $f(x, y) = c$ for a constant $c$; drawing several gives a **contour map**, like the lines on a hiking map. Close contours mean steep ground.

Limits in two variables are stricter: the value must be approached along **every** path. If two paths give different values, the limit doesn't exist. $\dfrac{x^2 - y^2}{x^2 + y^2}$ is $1$ along the $x$-axis and $-1$ along the $y$-axis, so it has no limit at the origin.`,
      ),
      graph(
        "A saddle",
        m`$z = x^2 - y^2$ goes up along the $x$-axis and down along the $y$-axis: a saddle (or a Pringle).`,
        {
          fns: [{ expr: "x^2 - y^2", kind: "surface" }],
          x: [-2, 2],
          y: [-2, 2],
          view: { yaw: 35, pitch: 30 },
        },
      ),
      graph(
        "Its contour map",
        m`The level curves $x^2 - y^2 = c$ are hyperbolas.`,
        { fns: [{ expr: "x^2 - y^2", kind: "xy" }], x: [-3, 3], y: [-3, 3] },
      ),
      practice(
        num(
          m`$f(x, y) = x^2y + 3y$. What is $f(2, -1)$?`,
          -7,
          m`$4(-1) + 3(-1) = -7$.`,
        ),
        choose(
          m`The level curves of $f(x, y) = x^2 + y^2$ are…`,
          ["Lines", "Circles centred at the origin", "Parabolas", "Hyperbolas"],
          1,
          m`$x^2 + y^2 = c$ is a circle of radius $\sqrt c$.`,
        ),
        choose(
          m`$\lim_{(x,y)\to(0,0)}\dfrac{xy}{x^2 + y^2}$:`,
          ["0", "1", "½", "Doesn't exist"],
          3,
          m`Along $y = 0$ it's 0; along $y = x$ it's $\tfrac{x^2}{2x^2} = \tfrac12$. Different paths, different values.`,
        ),
      ),
    ),
    lesson(
      "partials",
      "Partial derivatives",
      "Take partial derivatives, find tangent planes, and use the multivariable chain rule.",
      read(
        "One variable at a time",
        m`The **partial derivative** $f_x = \dfrac{\partial f}{\partial x}$ is the rate of change in the $x$ direction, holding $y$ fixed (treat $y$ as a constant). Likewise $f_y$.

The **tangent plane** to $z = f(x, y)$ at $(a, b)$:
$$z = f(a, b) + f_x(a, b)(x - a) + f_y(a, b)(y - b).$$

**Chain rule**: if $x$ and $y$ depend on $t$, then $\dfrac{dz}{dt} = f_x\dfrac{dx}{dt} + f_y\dfrac{dy}{dt}$.

Mixed second partials agree for nice functions: $f_{xy} = f_{yx}$ (Clairaut).`,
      ),
      example(
        "Partials and a tangent plane",
        m`$f(x, y) = x^2y + y^3$. Find the tangent plane at $(1, 2)$.`,
        m`$f_x = 2xy = 4$, $f_y = x^2 + 3y^2 = 13$, $f(1, 2) = 2 + 8 = 10$.`,
        m`$z = 10 + 4(x - 1) + 13(y - 2)$.`,
      ),
      practice(
        expr(
          m`$f(x, y) = x^3y^2 + \sin y$. Find $f_x$.`,
          "3x^2 y^2",
          m`Treat $y$ as a constant: $3x^2y^2$.`,
          { vars: ["x", "y"] },
        ),
        expr(
          m`Same $f$: find $f_y$.`,
          "2x^3 y + cos(y)",
          m`Treat $x$ as a constant: $2x^3y + \cos y$.`,
          { vars: ["x", "y"] },
        ),
        num(
          m`$z = x^2 + y^2$ with $x = t$, $y = 2t$. What is $\dfrac{dz}{dt}$ at $t = 1$?`,
          10,
          m`$2x\cdot1 + 2y\cdot2 = 2(1) + 4(2) = 10$. (Check: $z = 5t^2$, $z' = 10t$.)`,
        ),
      ),
    ),
    lesson(
      "gradient",
      "Gradients and directional derivatives",
      "Find the gradient, the rate of change in any direction, and the direction of steepest climb.",
      read(
        "The gradient",
        m`The **gradient** collects the partials: $\nabla f = \langle f_x, f_y\rangle$.

- The rate of change in the direction of a **unit** vector $\mathbf u$ is the **directional derivative** $D_{\mathbf u}f = \nabla f\cdot\mathbf u$.
- $\nabla f$ points in the direction of **steepest increase**, and $|\nabla f|$ is that steepest rate.
- $\nabla f$ is perpendicular to the level curves.`,
      ),
      graph(
        "Uphill arrows",
        m`The gradient field of $f = x^2 + y^2$ is $\langle 2x, 2y\rangle$: arrows pointing straight out, across the circular contours.`,
        {
          fns: [
            { expr: "2x", expr2: "2y", kind: "vector" },
            { expr: "x^2 + y^2", kind: "xy", color: "#b9b5ab" },
          ],
          x: [-3, 3],
          y: [-3, 3],
        },
      ),
      example(
        "A directional derivative",
        m`$f(x, y) = x^2y$. Rate of change at $(1, 3)$ towards $\langle 3, 4\rangle$?`,
        m`$\nabla f = \langle 2xy, x^2\rangle = \langle 6, 1\rangle$.`,
        m`Unit vector: $\mathbf u = \tfrac15\langle 3, 4\rangle$.`,
        m`$D_{\mathbf u}f = \tfrac15(18 + 4) = 4.4$.`,
      ),
      practice(
        num(
          m`$f(x, y) = x^2 + 3y$. Steepest rate of increase at $(2, 0)$? (3 decimal places)`,
          5,
          m`$\nabla f = \langle 2x, 3\rangle = \langle 4, 3\rangle$, with length $5$.`,
        ),
        num(
          m`$f(x, y) = xy$. Directional derivative at $(1, 2)$ in the direction $\langle 1, 0\rangle$?`,
          2,
          m`$\nabla f = \langle y, x\rangle = \langle 2, 1\rangle$; dotted with $\langle 1, 0\rangle$ gives $2$.`,
        ),
        choose(
          m`At a point, $\nabla f$ is…`,
          [
            "tangent to the level curve",
            "perpendicular to the level curve",
            "always zero",
            "parallel to the x-axis",
          ],
          1,
          m`Along a level curve $f$ doesn't change, so $\nabla f\cdot$(tangent) $= 0$.`,
        ),
      ),
    ),
    lesson(
      "optimisation-multi",
      "Optimisation in several variables",
      "Classify critical points with the second derivative test, and optimise with Lagrange multipliers.",
      read(
        "Peaks, pits and saddles",
        m`**Critical points** are where $\nabla f = \mathbf 0$. Classify them with
$$D = f_{xx}f_{yy} - f_{xy}^2:$$
- $D > 0$, $f_{xx} > 0$: local **min**;
- $D > 0$, $f_{xx} < 0$: local **max**;
- $D < 0$: **saddle point**;
- $D = 0$: the test says nothing.`,
      ),
      read(
        "Lagrange multipliers",
        m`To optimise $f$ subject to a constraint $g(x, y) = c$, solve
$$\nabla f = \lambda\nabla g, \qquad g = c.$$
At the best point, the level curve of $f$ just touches the constraint curve, so their normals (the gradients) are parallel.`,
      ),
      example(
        "Lagrange",
        m`Maximise $f = xy$ on the line $x + y = 10$.`,
        m`$\nabla f = \langle y, x\rangle$, $\nabla g = \langle 1, 1\rangle$: $y = \lambda$, $x = \lambda$.`,
        m`So $x = y$, and $x + y = 10$ gives $x = y = 5$: maximum $25$.`,
      ),
      practice(
        choose(
          m`$f(x, y) = x^2 - y^2$ at $(0, 0)$ is a…`,
          ["local min", "local max", "saddle point", "can't tell"],
          2,
          m`$f_{xx} = 2$, $f_{yy} = -2$, $f_{xy} = 0$: $D = -4 < 0$, a saddle.`,
        ),
        num(
          m`$f(x, y) = x^2 + y^2 - 4x + 6y$. What is its minimum value?`,
          -13,
          m`$\nabla f = \langle 2x - 4, 2y + 6\rangle = \mathbf 0$ at $(2, -3)$. $f(2, -3) = 4 + 9 - 8 - 18 = -13$, and $D = 4 > 0$, $f_{xx} > 0$: a min.`,
        ),
        num(
          m`Minimise $x^2 + y^2$ on the line $x + 2y = 5$. What is the minimum?`,
          5,
          m`$\langle 2x, 2y\rangle = \lambda\langle 1, 2\rangle$ gives $y = 2x$; then $5x = 5$, $x = 1$, $y = 2$: $1 + 4 = 5$.`,
        ),
      ),
    ),
    lesson(
      "double-integrals",
      "Double integrals",
      "Integrate over regions in the plane, swap the order, and use polar coordinates.",
      read(
        "Volume under a surface",
        m`$\displaystyle\iint_R f(x, y)\,dA$ adds up $f$ over a region $R$: the volume under the surface. Work it out as an **iterated integral**, inner one first:
$$\int_a^b\int_{g_1(x)}^{g_2(x)} f(x, y)\,dy\,dx.$$
On a rectangle the order doesn't matter (Fubini). On other regions, sketch it to get the limits, and swap the order if one way is easier.

**Polar**: for circles and discs, $x = r\cos\theta$, $y = r\sin\theta$, and $dA = r\,dr\,d\theta$ (don't forget the $r$).`,
      ),
      example(
        "In polar",
        m`Find $\displaystyle\iint_D (x^2 + y^2)\,dA$ over the disc $x^2 + y^2 \le 4$.`,
        m`In polar: $\displaystyle\int_0^{2\pi}\int_0^2 r^2\cdot r\,dr\,d\theta$.`,
        m`Inner: $\left[\tfrac{r^4}{4}\right]_0^2 = 4$. Outer: $4\cdot 2\pi = 8\pi$.`,
      ),
      practice(
        num(
          m`$\displaystyle\int_0^2\int_0^3 xy\,dy\,dx$`,
          9,
          m`Inner: $x\cdot\tfrac92$. Outer: $\tfrac92\cdot\tfrac{4}{2} = 9$.`,
        ),
        num(
          m`$\displaystyle\int_0^1\int_0^x 2\,dy\,dx$ (the area of a triangle, doubled)`,
          1,
          m`Inner: $2x$. Outer: $\int_0^1 2x\,dx = 1$.`,
        ),
        num(
          m`Area of the disc of radius 3, as $\displaystyle\int_0^{2\pi}\int_0^3 r\,dr\,d\theta$. (3 decimal places)`,
          9 * Math.PI,
          m`$\tfrac92\cdot2\pi = 9\pi \approx 28.274$.`,
          { tol: 0.002 },
        ),
      ),
    ),
    lesson(
      "triple-integrals",
      "Triple integrals",
      "Integrate over solids in rectangular, cylindrical and spherical coordinates.",
      read(
        "Three layers",
        m`$\displaystyle\iiint_E f\,dV$ adds up $f$ through a solid. With $f = 1$ it's the volume.

- **Cylindrical** ($r$, $\theta$, $z$): $dV = r\,dz\,dr\,d\theta$. Good for things round the $z$-axis.
- **Spherical** ($\rho$, $\phi$, $\theta$), with $\phi$ measured down from the $z$-axis: $dV = \rho^2\sin\phi\,d\rho\,d\phi\,d\theta$. Good for spheres and cones.

**Change of variables** in general multiplies by the absolute value of the **Jacobian** determinant; $r$ and $\rho^2\sin\phi$ are the Jacobians of these two.`,
      ),
      example(
        "The volume of a ball",
        m`Find the volume of a ball of radius $R$.`,
        m`$\displaystyle\int_0^{2\pi}\int_0^\pi\int_0^R \rho^2\sin\phi\,d\rho\,d\phi\,d\theta$.`,
        m`$\dfrac{R^3}{3}\cdot\left[-\cos\phi\right]_0^\pi\cdot 2\pi = \dfrac{R^3}{3}\cdot 2\cdot 2\pi = \dfrac43\pi R^3$.`,
      ),
      practice(
        num(
          m`$\displaystyle\int_0^1\int_0^2\int_0^3 1\,dz\,dy\,dx$`,
          6,
          m`The volume of a $1\times2\times3$ box.`,
        ),
        num(
          m`Volume of a cylinder of radius 2 and height 5, in cylindrical coordinates. (2 decimal places)`,
          20 * Math.PI,
          m`$\displaystyle\int_0^{2\pi}\int_0^2\int_0^5 r\,dz\,dr\,d\theta = 5\cdot2\cdot2\pi = 20\pi \approx 62.83$.`,
          { tol: 0.01 },
        ),
        choose(
          m`In spherical coordinates, $dV = $`,
          [
            m`$\rho\,d\rho\,d\phi\,d\theta$`,
            m`$\rho^2\sin\phi\,d\rho\,d\phi\,d\theta$`,
            m`$r\,dr\,d\theta\,dz$`,
            m`$\rho^2\cos\phi\,d\rho\,d\phi\,d\theta$`,
          ],
          1,
          m`The Jacobian of the spherical change of variables is $\rho^2\sin\phi$.`,
        ),
      ),
    ),
    lesson(
      "line-integrals",
      "Vector fields and line integrals",
      "Compute work along a path, and spot and use conservative fields.",
      read(
        "Fields and paths",
        m`A **vector field** $\mathbf F(x, y) = \langle P, Q\rangle$ puts an arrow at every point: wind, a force, a flow.

The **line integral** $\displaystyle\int_C\mathbf F\cdot d\mathbf r$ adds up the part of $\mathbf F$ along a path $C$: the **work** done moving along it. With $C$ given by $\mathbf r(t)$, $a \le t \le b$:
$$\int_C\mathbf F\cdot d\mathbf r = \int_a^b\mathbf F(\mathbf r(t))\cdot\mathbf r'(t)\,dt.$$

A field is **conservative** if $\mathbf F = \nabla f$ for some potential $f$. Then the integral depends only on the endpoints: $\int_C\nabla f\cdot d\mathbf r = f(B) - f(A)$. In 2D, test with $P_y = Q_x$ (on a region with no holes).`,
      ),
      graph(
        "A swirl",
        m`$\mathbf F = \langle -y, x\rangle$ circulates round the origin. Going round a circle, it always pushes you along, so the work round a loop isn't zero: it isn't conservative.`,
        {
          fns: [{ expr: "-y", expr2: "x", kind: "vector" }],
          x: [-3, 3],
          y: [-3, 3],
        },
      ),
      example(
        "Work round a circle",
        m`$\mathbf F = \langle -y, x\rangle$ once round the unit circle, anticlockwise.`,
        m`$\mathbf r = \langle\cos t, \sin t\rangle$, $\mathbf r' = \langle -\sin t, \cos t\rangle$, $\mathbf F(\mathbf r) = \langle -\sin t, \cos t\rangle$.`,
        m`$\mathbf F\cdot\mathbf r' = \sin^2 t + \cos^2 t = 1$, so the work is $\int_0^{2\pi}1\,dt = 2\pi$.`,
      ),
      practice(
        choose(
          m`Is $\mathbf F = \langle 2xy, x^2\rangle$ conservative?`,
          ["Yes: P_y = Q_x = 2x", "No", "Only on the x-axis", "Can't tell"],
          0,
          m`$P_y = 2x$, $Q_x = 2x$. A potential is $f = x^2y$.`,
        ),
        num(
          m`With $\mathbf F = \nabla(x^2y)$, the work from $(0, 0)$ to $(2, 3)$ along any path?`,
          12,
          m`$f(2, 3) - f(0, 0) = 4\cdot3 - 0 = 12$.`,
        ),
        num(
          m`$\mathbf F = \langle 1, 0\rangle$ along the straight path from $(0, 0)$ to $(5, 2)$: the work?`,
          5,
          m`$\mathbf F = \nabla x$, so the work is $5 - 0 = 5$.`,
        ),
      ),
    ),
    lesson(
      "greens",
      "Green's theorem",
      "Turn a line integral round a closed curve into a double integral over the inside, and back.",
      read(
        "Round the edge, or over the inside",
        m`For a simple closed curve $C$ traversed anticlockwise around a region $D$:
$$\oint_C P\,dx + Q\,dy = \iint_D\left(\frac{\partial Q}{\partial x} - \frac{\partial P}{\partial y}\right)dA.$$
The left side is the **circulation** round the edge; the right adds up the little rotations inside (the scalar curl). Use whichever is easier.

A neat use: area $= \dfrac12\displaystyle\oint_C x\,dy - y\,dx$.`,
      ),
      example(
        "Green's for the swirl",
        m`Circulation of $\langle -y, x\rangle$ round the unit circle, by Green's theorem.`,
        m`$Q_x - P_y = 1 - (-1) = 2$.`,
        m`$\iint_D 2\,dA = 2\cdot(\text{area}) = 2\pi$, matching the line integral.`,
      ),
      practice(
        num(
          m`$\displaystyle\oint_C (x^2\,dx + xy\,dy)$ round the unit square $[0,1]^2$, anticlockwise.`,
          0.5,
          m`$Q_x - P_y = y - 0$; $\displaystyle\int_0^1\int_0^1 y\,dy\,dx = \tfrac12$.`,
        ),
        num(
          m`Circulation of $\langle -y, x\rangle$ round a circle of radius 3. (2 decimal places)`,
          18 * Math.PI,
          m`$2\cdot$ area $= 2\cdot 9\pi = 18\pi \approx 56.55$.`,
          { tol: 0.01 },
        ),
        written(
          m`Why is the circulation of a conservative field round any closed curve zero?`,
          m`Because the integral of a gradient only depends on the endpoints, f(B) - f(A), and on a closed curve the start and end are the same point, so it's zero. (Equivalently Q_x - P_y = 0 in Green's theorem.)`,
          m`For $\mathbf F = \nabla f$, $\oint\mathbf F\cdot d\mathbf r = f(\text{end}) - f(\text{start})$, and a closed curve ends where it starts. In Green's terms, $Q_x = P_y$, so the double integral is of zero.`,
        ),
      ),
    ),
    lesson(
      "surface-integrals",
      "Surface integrals",
      "Parametrise surfaces and compute surface area and flux.",
      read(
        "Over a surface",
        m`A surface can be described by $\mathbf r(u, v)$. Its small patches have area $|\mathbf r_u\times\mathbf r_v|\,du\,dv$, so
$$\text{area} = \iint|\mathbf r_u\times\mathbf r_v|\,dA.$$
For a graph $z = g(x, y)$ this is $\displaystyle\iint\sqrt{1 + g_x^2 + g_y^2}\,dA$.

The **flux** of a field through an oriented surface measures how much flows through it:
$$\iint_S\mathbf F\cdot d\mathbf S = \iint\mathbf F(\mathbf r(u, v))\cdot(\mathbf r_u\times\mathbf r_v)\,dA.$$`,
      ),
      example(
        "Flux through a disc",
        m`$\mathbf F = \langle 0, 0, 3\rangle$ through the disc $x^2 + y^2 \le 4$ in the plane $z = 0$, facing up.`,
        m`The unit normal is $\mathbf k$, and $\mathbf F\cdot\mathbf k = 3$ everywhere.`,
        m`Flux $= 3\times$ area $= 3\cdot 4\pi = 12\pi$.`,
      ),
      practice(
        num(
          m`Surface area of the plane $z = 2x + 2y$ above the unit square. (3 decimal places)`,
          3,
          m`$\sqrt{1 + 4 + 4} = 3$, times area 1: $3$.`,
        ),
        num(
          m`Flux of $\langle 0, 0, 1\rangle$ up through the square $[0, 2]\times[0, 3]$ in the plane $z = 5$.`,
          6,
          m`$\mathbf F\cdot\mathbf k = 1$ over area $6$.`,
        ),
        num(
          m`Surface area of a sphere of radius 2. (2 decimal places)`,
          16 * Math.PI,
          m`$4\pi R^2 = 16\pi \approx 50.27$.`,
          { tol: 0.01 },
        ),
      ),
    ),
    lesson(
      "stokes-divergence",
      "Stokes' and the divergence theorem",
      "Use curl and divergence, and the two big theorems that link boundaries and insides.",
      read(
        "Curl and divergence",
        m`For $\mathbf F = \langle P, Q, R\rangle$:
- **divergence** $\nabla\cdot\mathbf F = P_x + Q_y + R_z$: how much the flow spreads out from a point;
- **curl** $\nabla\times\mathbf F$: how much and which way it swirls.`,
      ),
      read(
        "Two theorems, one idea",
        m`What happens on the boundary equals the total of something inside.

**Stokes' theorem** (a surface $S$ with boundary curve $C$):
$$\oint_C\mathbf F\cdot d\mathbf r = \iint_S(\nabla\times\mathbf F)\cdot d\mathbf S.$$

**Divergence theorem** (a solid $E$ with closed surface $S$, facing out):
$$\iint_S\mathbf F\cdot d\mathbf S = \iiint_E\nabla\cdot\mathbf F\,dV.$$
Green's theorem is the flat version of Stokes'. And the fundamental theorem of calculus is the one-dimensional version of all of them.`,
      ),
      example(
        "Flux out of a ball",
        m`Flux of $\mathbf F = \langle x, y, z\rangle$ out of the sphere of radius 2.`,
        m`$\nabla\cdot\mathbf F = 1 + 1 + 1 = 3$.`,
        m`Flux $= \iiint 3\,dV = 3\cdot\tfrac43\pi(2)^3 = 32\pi$.`,
      ),
      practice(
        expr(
          m`Divergence of $\mathbf F = \langle x^2, yz, z\rangle$ (in terms of $x$, $y$, $z$).`,
          "2x + z + 1",
          m`$\partial_x(x^2) + \partial_y(yz) + \partial_z(z) = 2x + z + 1$.`,
          { vars: ["x", "y", "z"] },
        ),
        num(
          m`Flux of $\langle x, y, z\rangle$ out of the unit cube $[0,1]^3$.`,
          3,
          m`Divergence 3 times volume 1.`,
        ),
        choose(
          m`The curl of any gradient field $\nabla f$ is…`,
          [m`$\mathbf 0$`, m`$\nabla f$`, m`$\nabla^2 f$`, "Undefined"],
          0,
          m`$\nabla\times\nabla f = \mathbf 0$: gradient fields don't swirl (mixed partials are equal).`,
        ),
      ),
    ),
  ],
};
