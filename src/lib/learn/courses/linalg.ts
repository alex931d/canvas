import {
  choose,
  type Course,
  example,
  graph,
  lesson,
  num,
  practice,
  read,
  written,
} from "../types";

const m = String.raw;

export const LINALG: Course = {
  id: "linalg",
  title: "Linear Algebra",
  subject: "Linear algebra",
  blurb:
    "Systems, matrices, determinants, vector spaces, eigenvalues, orthogonality and the SVD.",
  level:
    "For a first linear algebra course. You'll need confident algebra; no calculus required.",
  icon: "🧮",
  cover: "window",
  track: "linalg",
  lessons: [
    lesson(
      "systems",
      "Systems of linear equations",
      "Solve linear systems by row reduction and say how many solutions they have.",
      read(
        "Equations as a matrix",
        m`A **linear system** like
$$\begin{aligned} x + 2y &= 5 \\ 3x - y &= 1 \end{aligned}$$
is stored as an **augmented matrix** $\left[\begin{array}{cc|c} 1 & 2 & 5 \\ 3 & -1 & 1 \end{array}\right]$.

Three **row operations** never change the solutions: swap two rows, multiply a row by a non-zero number, add a multiple of one row to another. Use them to reach **echelon form** (a staircase of leading entries with zeros below), then back-substitute, or carry on to **reduced echelon form** (leading 1s with zeros above and below).

A linear system has **no solution, exactly one, or infinitely many**: never two. A row $[0\ 0 \mid c]$ with $c \ne 0$ means no solution; a column with no leading entry means a **free variable** and infinitely many.`,
      ),
      graph(
        "Two lines, three outcomes",
        m`Each equation in two unknowns is a line; a solution is a point on both. The slider changes the second line's slope.`,
        {
          fns: [{ expr: "(5 - x)/2" }, { expr: "m*x - 1" }],
          params: [{ name: "m", value: 3, min: -3, max: 3 }],
          x: [-4, 6],
          y: [-4, 6],
          points: [{ x: 1, y: 2, label: "(1, 2)" }],
        },
        m`Find the slope where the lines are parallel (no solution). For one slope and one intercept they'd be the same line: infinitely many.`,
      ),
      example(
        "Row reducing",
        m`Solve $x + 2y = 5$, $3x - y = 1$.`,
        m`$R_2 \leftarrow R_2 - 3R_1$: $\left[\begin{array}{cc|c} 1 & 2 & 5 \\ 0 & -7 & -14 \end{array}\right]$.`,
        m`So $y = 2$, and back-substituting, $x = 5 - 4 = 1$.`,
      ),
      practice(
        num(
          m`Solve $2x + y = 7$, $x - y = 2$. What is $x$?`,
          3,
          m`Adding the equations: $3x = 9$, $x = 3$.`,
        ),
        num(m`Same system: what is $y$?`, 1, m`$y = x - 2 = 1$.`),
        choose(
          m`How many solutions does $x + y = 2$, $2x + 2y = 5$ have?`,
          ["none", "exactly one", "exactly two", "infinitely many"],
          0,
          m`Doubling the first gives $2x + 2y = 4 \ne 5$: parallel lines. Row reducing leaves $[0\ 0 \mid 1]$.`,
        ),
        choose(
          m`A system of 3 equations in 5 unknowns has at least one solution. Then it has…`,
          [
            "exactly one solution",
            "infinitely many solutions",
            "exactly two solutions",
            "it depends",
          ],
          1,
          m`At most 3 leading entries for 5 variables leaves at least 2 free variables, so infinitely many.`,
        ),
      ),
    ),
    lesson(
      "matrix-algebra",
      "Matrix algebra",
      "Multiply matrices and know which rules of ordinary arithmetic still hold.",
      read(
        "Multiplying matrices",
        m`If $A$ is $m\times n$ and $B$ is $n\times p$, then $AB$ is $m\times p$, and its $(i, j)$ entry is **row $i$ of $A$ dotted with column $j$ of $B$**. The inner sizes must match.

What still works: $(AB)C = A(BC)$, $A(B + C) = AB + AC$, $IA = AI = A$.

What doesn't:
- usually $AB \ne BA$;
- $AB = 0$ doesn't mean $A = 0$ or $B = 0$;
- $AB = AC$ doesn't mean $B = C$.

The **transpose** swaps rows and columns, and reverses products: $(AB)^T = B^TA^T$.`,
      ),
      example(
        "Order matters",
        m`$A = \begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix}$, $B = \begin{bmatrix} 0 & 1 \\ 1 & 0 \end{bmatrix}$. Find $AB$ and $BA$.`,
        m`$AB = \begin{bmatrix} 2 & 1 \\ 4 & 3 \end{bmatrix}$: $B$ on the right swaps $A$'s **columns**.`,
        m`$BA = \begin{bmatrix} 3 & 4 \\ 1 & 2 \end{bmatrix}$: $B$ on the left swaps $A$'s **rows**. Different.`,
      ),
      practice(
        num(
          m`$A = \begin{bmatrix} 2 & 0 \\ 1 & 3 \end{bmatrix}$, $B = \begin{bmatrix} 1 & 4 \\ 2 & -1 \end{bmatrix}$. The entry in row 2, column 1 of $AB$?`,
          7,
          m`Row 2 of $A$ dotted with column 1 of $B$: $1(1) + 3(2) = 7$.`,
        ),
        choose(
          m`$A$ is $2\times3$ and $B$ is $3\times4$. The size of $AB$?`,
          ["2 × 4", "3 × 3", "4 × 2", "AB isn't defined"],
          0,
          m`Outer sizes: $2\times4$.`,
        ),
        choose(
          m`$(AB)^T$ equals…`,
          ["AᵀBᵀ", "BᵀAᵀ", "BA", "AB"],
          1,
          m`Transposing reverses the order: $(AB)^T = B^TA^T$.`,
        ),
      ),
    ),
    lesson(
      "inverses",
      "Inverses",
      "Find inverses and use them to solve systems.",
      read(
        "Undoing a matrix",
        m`A square matrix $A$ is **invertible** if some $A^{-1}$ has $AA^{-1} = A^{-1}A = I$. Then $A\mathbf x = \mathbf b$ has exactly one solution, $\mathbf x = A^{-1}\mathbf b$.

For $2\times2$:
$$\begin{bmatrix} a & b \\ c & d \end{bmatrix}^{-1} = \frac{1}{ad - bc}\begin{bmatrix} d & -b \\ -c & a \end{bmatrix},$$
which exists only if $ad - bc \ne 0$.

For bigger matrices, row reduce $[A \mid I]$; if the left side becomes $I$, the right side is $A^{-1}$.

The **invertible matrix theorem**: for square $A$, these all say the same thing:
- $A$ is invertible;
- $\det A \ne 0$;
- $A\mathbf x = \mathbf 0$ has only $\mathbf x = \mathbf 0$;
- the columns are independent;
- the rank is $n$.

$(AB)^{-1} = B^{-1}A^{-1}$.`,
      ),
      example(
        "Solving with an inverse",
        m`Solve $\begin{bmatrix} 2 & 1 \\ 5 & 3 \end{bmatrix}\mathbf x = \begin{bmatrix} 1 \\ 2 \end{bmatrix}$.`,
        m`$ad - bc = 6 - 5 = 1$, so $A^{-1} = \begin{bmatrix} 3 & -1 \\ -5 & 2 \end{bmatrix}$.`,
        m`$\mathbf x = A^{-1}\mathbf b = \begin{bmatrix} 3 - 2 \\ -5 + 4 \end{bmatrix} = \begin{bmatrix} 1 \\ -1 \end{bmatrix}$.`,
      ),
      practice(
        num(
          m`$A = \begin{bmatrix} 4 & 7 \\ 2 & 6 \end{bmatrix}$. The top-left entry of $A^{-1}$?`,
          0.6,
          m`$ad - bc = 24 - 14 = 10$; top-left is $\dfrac{6}{10} = 0.6$.`,
        ),
        num(
          m`For which $k$ is $\begin{bmatrix} 2 & 4 \\ 3 & k \end{bmatrix}$ **not** invertible?`,
          6,
          m`$2k - 12 = 0$, $k = 6$.`,
        ),
        choose(
          m`For a square matrix $A$, which does **not** mean $A$ is invertible?`,
          [
            "det A ≠ 0",
            "Ax = 0 has only the zero solution",
            "A has no zero entries",
            "the columns of A are independent",
          ],
          2,
          m`$\begin{bmatrix} 1 & 1 \\ 1 & 1 \end{bmatrix}$ has no zeros but isn't invertible.`,
        ),
      ),
    ),
    lesson(
      "determinants",
      "Determinants",
      "Compute determinants and know what row operations do to them.",
      read(
        "A number for a square matrix",
        m`For $2\times2$, $\det\begin{bmatrix} a & b \\ c & d \end{bmatrix} = ad - bc$. For bigger matrices, **expand along a row**:
$$\det A = \sum_j (-1)^{i+j} a_{ij} \det A_{ij},$$
where $A_{ij}$ deletes row $i$ and column $j$. Pick the row or column with the most zeros.

Shortcuts and rules:
- a **triangular** matrix's determinant is the product of its diagonal;
- swapping two rows flips the sign;
- multiplying a row by $k$ multiplies the determinant by $k$;
- adding a multiple of one row to another changes nothing;
- $\det(AB) = \det A \det B$, $\det A^T = \det A$, and for $n\times n$, $\det(kA) = k^n\det A$.

Geometrically, $|\det A|$ is how much $A$ scales **area** (or volume), and a negative sign means it flips orientation.`,
      ),
      example(
        "Cofactor expansion",
        m`$\det\begin{bmatrix} 2 & 0 & 1 \\ 1 & 3 & 2 \\ 1 & 1 & 1 \end{bmatrix}$`,
        m`Along row 1: $2\det\begin{bmatrix} 3 & 2 \\ 1 & 1 \end{bmatrix} - 0 + 1\det\begin{bmatrix} 1 & 3 \\ 1 & 1 \end{bmatrix}$.`,
        m`$= 2(1) + 1(-2) = 0$. The matrix isn't invertible: indeed row 2 minus row 3 is $(0, 2, 1)$, which is row 1 minus row 3.`,
      ),
      practice(
        num(
          m`$\det\begin{bmatrix} 3 & 8 \\ 4 & 6 \end{bmatrix}$`,
          -14,
          m`$18 - 32 = -14$.`,
        ),
        num(
          m`$\det\begin{bmatrix} 1 & 2 & 3 \\ 0 & 4 & 5 \\ 0 & 0 & 6 \end{bmatrix}$`,
          24,
          m`Triangular: $1 \cdot 4 \cdot 6 = 24$.`,
        ),
        num(
          m`$A$ is $3\times3$ with $\det A = 5$. What is $\det(2A)$?`,
          40,
          m`$2^3 \cdot 5 = 40$: every one of the 3 rows is doubled.`,
        ),
        choose(
          m`Swapping two rows of a matrix…`,
          [
            "leaves the determinant alone",
            "changes its sign",
            "doubles it",
            "makes it zero",
          ],
          1,
          m`Each swap flips the sign.`,
        ),
      ),
    ),
    lesson(
      "subspaces",
      "Vector spaces and subspaces",
      "Decide whether a set is a subspace, and meet the column space and null space.",
      read(
        "Closed under the operations",
        m`A **vector space** is a set you can add and scale in, following the usual rules: $\mathbb R^n$, but also polynomials, matrices and functions.

A **subspace** $H$ of a vector space is a subset that:
1. contains $\mathbf 0$;
2. is closed under addition (if $\mathbf u, \mathbf v \in H$ then $\mathbf u + \mathbf v \in H$);
3. is closed under scaling ($c\mathbf u \in H$).

In $\mathbb R^2$ the subspaces are just $\{\mathbf 0\}$, lines through the origin, and $\mathbb R^2$ itself.

The **span** of some vectors (all their combinations) is always a subspace. Two come with every matrix $A$:
- the **column space** $\operatorname{Col} A$: the span of the columns, the $\mathbf b$ for which $A\mathbf x = \mathbf b$ can be solved;
- the **null space** $\operatorname{Nul} A$: all $\mathbf x$ with $A\mathbf x = \mathbf 0$.`,
      ),
      practice(
        choose(
          m`Which is a subspace of $\mathbb R^2$?`,
          [
            "{(x, y) : y = 2x}",
            "{(x, y) : y = 2x + 1}",
            "{(x, y) : x ≥ 0}",
            "{(x, y) : xy = 0}",
          ],
          0,
          m`$y = 2x + 1$ misses the origin; $x \ge 0$ fails scaling by $-1$; $xy = 0$ (the two axes) fails addition: $(1, 0) + (0, 1)$.`,
        ),
        choose(
          m`$A$ is a $3\times5$ matrix. Its null space lives in…`,
          ["ℝ³", "ℝ⁵", "ℝ¹⁵", "ℝ²"],
          1,
          m`$A\mathbf x$ needs $\mathbf x$ with 5 entries, so $\operatorname{Nul} A \subseteq \mathbb R^5$. (The column space is in $\mathbb R^3$.)`,
        ),
        written(
          m`Show that the null space of a matrix $A$ is a subspace.`,
          m`A0 = 0 so 0 is in it. If Au = 0 and Av = 0 then A(u + v) = Au + Av = 0, so it's closed under addition. A(cu) = cAu = c0 = 0, so it's closed under scaling. All three conditions hold.`,
          m`$A\mathbf 0 = \mathbf 0$. If $A\mathbf u = A\mathbf v = \mathbf 0$, then $A(\mathbf u + \mathbf v) = \mathbf 0 + \mathbf 0 = \mathbf 0$ and $A(c\mathbf u) = cA\mathbf u = \mathbf 0$. All three conditions hold.`,
        ),
      ),
    ),
    lesson(
      "bases",
      "Independence, bases and dimension",
      "Test for independence, find bases, and use rank plus nullity.",
      read(
        "No wasted vectors",
        m`Vectors are **linearly independent** if the only combination giving $\mathbf 0$ is the one with all weights zero. Otherwise one of them is a combination of the others. Test: put them as columns of $A$ and row reduce. They're independent exactly when **every column has a leading entry**.

A **basis** of a subspace is an independent set that spans it. Every basis has the same number of vectors, the **dimension**:
- $\dim\mathbb R^n = n$;
- polynomials of degree at most $n$ have dimension $n + 1$.

For an $m\times n$ matrix:
- the **rank** is $\dim\operatorname{Col}A$, the number of leading entries (pivot columns);
- the **nullity** is $\dim\operatorname{Nul}A$, the number of free variables;
- the **rank–nullity theorem**: $\operatorname{rank}A + \operatorname{nullity}A = n$, the number of columns.`,
      ),
      example(
        "A basis for the column space",
        m`$A = \begin{bmatrix} 1 & 2 & 0 & 1 \\ 2 & 4 & 1 & 4 \\ 3 & 6 & 1 & 5 \end{bmatrix}$`,
        m`Row reduce: $\begin{bmatrix} 1 & 2 & 0 & 1 \\ 0 & 0 & 1 & 2 \\ 0 & 0 & 0 & 0 \end{bmatrix}$. The pivots are in columns 1 and 3.`,
        m`So columns 1 and 3 **of the original $A$** are a basis of $\operatorname{Col}A$: rank 2. Four columns, so the nullity is $4 - 2 = 2$.`,
      ),
      practice(
        num(
          m`The rank of $\begin{bmatrix} 1 & 2 \\ 2 & 4 \end{bmatrix}$?`,
          1,
          m`Row 2 is twice row 1: one pivot.`,
        ),
        num(
          m`A $4\times6$ matrix has rank 4. Its nullity?`,
          2,
          m`$6 - 4 = 2$.`,
        ),
        choose(
          m`Are $(1, 2, 3)$, $(4, 5, 6)$, $(7, 8, 9)$ linearly independent?`,
          ["yes", "no"],
          1,
          m`$(7, 8, 9) = 2(4, 5, 6) - (1, 2, 3)$. Equivalently the determinant is 0.`,
        ),
        num(
          m`The dimension of the space of polynomials of degree at most 3?`,
          4,
          m`Basis $1, t, t^2, t^3$: dimension 4.`,
        ),
      ),
    ),
    lesson(
      "transformations",
      "Linear transformations",
      "See a matrix as a map, find the matrix of a transformation, and read kernel and image.",
      read(
        "Matrices move space",
        m`A **linear transformation** $T$ keeps addition and scaling: $T(\mathbf u + \mathbf v) = T\mathbf u + T\mathbf v$ and $T(c\mathbf u) = cT\mathbf u$. Every linear $T:\mathbb R^n \to \mathbb R^m$ is multiplication by a matrix, whose **columns are where the basis vectors go**:
$$A = \big[\,T\mathbf e_1 \ \ T\mathbf e_2 \ \cdots\ T\mathbf e_n\,\big].$$

The **kernel** of $T$ (what goes to $\mathbf 0$) is $\operatorname{Nul}A$; the **image** (everything it can reach) is $\operatorname{Col}A$.

In a different basis $B$ (columns of $P$), the same map has matrix $P^{-1}AP$.`,
      ),
      graph(
        "What a matrix does to a circle",
        m`The unit circle after $A = \begin{bmatrix} a & b \\ c & k \end{bmatrix}$. The columns $(a, c)$ and $(b, k)$ are where $(1, 0)$ and $(0, 1)$ land. A linear map always turns the circle into an ellipse, or squashes it to a segment.`,
        {
          fns: [
            {
              expr: "a*cos(t) + b*sin(t)",
              expr2: "c*cos(t) + k*sin(t)",
              kind: "param",
              t: [0, 6.2832],
            },
            {
              expr: "cos(t)",
              expr2: "sin(t)",
              kind: "param",
              t: [0, 6.2832],
              color: "#b9b5ab",
            },
          ],
          params: [
            { name: "a", value: 2, min: -3, max: 3 },
            { name: "b", value: 1, min: -3, max: 3 },
            { name: "c", value: 0, min: -3, max: 3 },
            { name: "k", value: 1, min: -3, max: 3 },
          ],
          x: [-4, 4],
          y: [-2.5, 2.5],
        },
        m`The ellipse's area is $|ak - bc|$ times the circle's. Make $ak = bc$ and watch it flatten to a segment: the determinant is 0.`,
      ),
      practice(
        choose(
          m`The matrix that rotates the plane by $90^\circ$ anticlockwise?`,
          [
            "[[0, −1], [1, 0]]",
            "[[0, 1], [−1, 0]]",
            "[[1, 0], [0, −1]]",
            "[[−1, 0], [0, −1]]",
          ],
          0,
          m`$\mathbf e_1 \to (0, 1)$ and $\mathbf e_2 \to (-1, 0)$; those are the columns: $\begin{bmatrix} 0 & -1 \\ 1 & 0 \end{bmatrix}$.`,
        ),
        num(
          m`$T\mathbf x = \begin{bmatrix} 2 & 1 \\ 0 & 3 \end{bmatrix}\mathbf x$. The first coordinate of $T(1, 2)$?`,
          4,
          m`$T(1, 2) = (2 + 2, 6) = (4, 6)$.`,
        ),
        num(
          m`By what factor does that $T$ scale areas?`,
          6,
          m`$|\det| = |6 - 0| = 6$.`,
        ),
      ),
    ),
    lesson(
      "eigen",
      "Eigenvalues and eigenvectors",
      "Find eigenvalues from the characteristic polynomial, and their eigenvectors.",
      read(
        "Directions that don't turn",
        m`An **eigenvector** of $A$ is a non-zero $\mathbf v$ that $A$ only stretches: $A\mathbf v = \lambda\mathbf v$. The number $\lambda$ is its **eigenvalue**.

$A\mathbf v = \lambda\mathbf v$ means $(A - \lambda I)\mathbf v = \mathbf 0$ has a non-zero solution, so
$$\det(A - \lambda I) = 0,$$
the **characteristic equation**. Solve it for $\lambda$; then the **eigenspace** for each $\lambda$ is $\operatorname{Nul}(A - \lambda I)$.

For $2\times2$, $\lambda^2 - (\operatorname{tr}A)\lambda + \det A = 0$: the eigenvalues add to the **trace** and multiply to the **determinant**. A triangular matrix's eigenvalues are its diagonal entries.

**Multiplicity**: how many times $\lambda$ is a root is its *algebraic* multiplicity; the dimension of its eigenspace is its *geometric* multiplicity, which can be smaller.`,
      ),
      graph(
        "Watch the arrows",
        m`Each arrow is $A\mathbf x$ for $A = \begin{bmatrix} 2 & 1 \\ 1 & 2 \end{bmatrix}$, drawn at $\mathbf x$. Along the two grey lines the arrows point straight along the line: those are the eigenvectors $(1, 1)$, with $\lambda = 3$, and $(1, -1)$, with $\lambda = 1$.`,
        {
          fns: [
            { expr: "2x + y", expr2: "x + 2y", kind: "vector" },
            { expr: "x", color: "#b9b5ab" },
            { expr: "-x", color: "#b9b5ab" },
          ],
          x: [-4, 4],
          y: [-2.5, 2.5],
        },
      ),
      example(
        "Finding them",
        m`$A = \begin{bmatrix} 4 & 1 \\ 2 & 3 \end{bmatrix}$`,
        m`$\lambda^2 - 7\lambda + 10 = 0$, so $\lambda = 5$ or $2$.`,
        m`$\lambda = 5$: $A - 5I = \begin{bmatrix} -1 & 1 \\ 2 & -2 \end{bmatrix}$, so $\mathbf v = (1, 1)$. $\lambda = 2$: $A - 2I = \begin{bmatrix} 2 & 1 \\ 2 & 1 \end{bmatrix}$, so $\mathbf v = (1, -2)$.`,
      ),
      practice(
        num(
          m`The larger eigenvalue of $\begin{bmatrix} 5 & 2 \\ 2 & 2 \end{bmatrix}$?`,
          6,
          m`$\lambda^2 - 7\lambda + 6 = 0$: $\lambda = 6$ or $1$.`,
        ),
        num(
          m`The smaller eigenvalue of $\begin{bmatrix} 3 & 7 \\ 0 & -2 \end{bmatrix}$?`,
          -2,
          m`Triangular: the diagonal, $3$ and $-2$.`,
        ),
        choose(
          m`Which is an eigenvector of $\begin{bmatrix} 5 & 2 \\ 2 & 2 \end{bmatrix}$ for $\lambda = 6$?`,
          ["(2, 1)", "(1, 2)", "(1, −2)", "(1, 0)"],
          0,
          m`$A(2, 1) = (12, 6) = 6(2, 1)$.`,
        ),
      ),
    ),
    lesson(
      "diagonalisation",
      "Diagonalisation",
      "Write A = PDP⁻¹ and use it to compute powers.",
      read(
        "Changing to the eigenvector basis",
        m`If an $n\times n$ matrix has $n$ independent eigenvectors, put them as the columns of $P$ and their eigenvalues on the diagonal of $D$ (same order). Then
$$A = PDP^{-1}.$$
That makes powers easy: $A^k = PD^kP^{-1}$, and $D^k$ just raises each diagonal entry to the $k$.

When does it work?
- $n$ **distinct** eigenvalues are enough.
- With repeats, each eigenvalue's eigenspace must be as big as its multiplicity.
- $\begin{bmatrix} 1 & 1 \\ 0 & 1 \end{bmatrix}$ is the classic failure: $\lambda = 1$ twice, but only one independent eigenvector.`,
      ),
      example(
        "Powers",
        m`$A = \begin{bmatrix} 2 & 1 \\ 1 & 2 \end{bmatrix}$. Find $A^k$.`,
        m`Eigenvalues 3 and 1 with eigenvectors $(1, 1)$ and $(1, -1)$: $P = \begin{bmatrix} 1 & 1 \\ 1 & -1 \end{bmatrix}$, $D = \begin{bmatrix} 3 & 0 \\ 0 & 1 \end{bmatrix}$, $P^{-1} = \tfrac12\begin{bmatrix} 1 & 1 \\ 1 & -1 \end{bmatrix}$.`,
        m`$A^k = PD^kP^{-1} = \dfrac12\begin{bmatrix} 3^k + 1 & 3^k - 1 \\ 3^k - 1 & 3^k + 1 \end{bmatrix}$.`,
      ),
      practice(
        num(
          m`For that $A$, the top-left entry of $A^3$?`,
          14,
          m`$\tfrac12(27 + 1) = 14$.`,
        ),
        num(
          m`$A = PDP^{-1}$ with $D = \begin{bmatrix} 2 & 0 \\ 0 & 3 \end{bmatrix}$. What is $\det A$?`,
          6,
          m`$\det A = \det D = 6$.`,
        ),
        choose(
          m`Which matrix is **not** diagonalisable?`,
          [
            "[[1, 1], [0, 1]]",
            "[[1, 0], [0, 2]]",
            "[[2, 1], [1, 2]]",
            "[[3, 0], [0, 3]]",
          ],
          0,
          m`$\lambda = 1$ twice, but $A - I = \begin{bmatrix} 0 & 1 \\ 0 & 0 \end{bmatrix}$ has a one-dimensional null space.`,
        ),
      ),
    ),
    lesson(
      "orthogonality",
      "Orthogonality",
      "Use dot products, projections and the Gram–Schmidt process.",
      read(
        "Right angles",
        m`The **dot product** $\mathbf u\cdot\mathbf v = u_1v_1 + \dots + u_nv_n$ gives length, $\|\mathbf v\| = \sqrt{\mathbf v\cdot\mathbf v}$, and angle, $\cos\theta = \dfrac{\mathbf u\cdot\mathbf v}{\|\mathbf u\|\|\mathbf v\|}$. Vectors are **orthogonal** when $\mathbf u\cdot\mathbf v = 0$.

The **projection** of $\mathbf v$ onto $\mathbf u$ is the part of $\mathbf v$ along $\mathbf u$:
$$\operatorname{proj}_{\mathbf u}\mathbf v = \frac{\mathbf v\cdot\mathbf u}{\mathbf u\cdot\mathbf u}\,\mathbf u,$$
and $\mathbf v - \operatorname{proj}_{\mathbf u}\mathbf v$ is orthogonal to $\mathbf u$.

**Gram–Schmidt** turns any basis $\mathbf v_1, \mathbf v_2, \dots$ into an orthogonal one: keep $\mathbf u_1 = \mathbf v_1$, then subtract from each new vector its projections onto the ones already made:
$$\mathbf u_2 = \mathbf v_2 - \operatorname{proj}_{\mathbf u_1}\mathbf v_2, \quad \mathbf u_3 = \mathbf v_3 - \operatorname{proj}_{\mathbf u_1}\mathbf v_3 - \operatorname{proj}_{\mathbf u_2}\mathbf v_3, \ \dots$$
Divide each by its length for an **orthonormal** basis.`,
      ),
      example(
        "Gram–Schmidt",
        m`Make $\mathbf v_1 = (1, 1, 0)$, $\mathbf v_2 = (1, 0, 1)$ orthogonal.`,
        m`$\mathbf u_1 = (1, 1, 0)$. $\operatorname{proj}_{\mathbf u_1}\mathbf v_2 = \tfrac12(1, 1, 0)$.`,
        m`$\mathbf u_2 = (1, 0, 1) - (\tfrac12, \tfrac12, 0) = (\tfrac12, -\tfrac12, 1)$. Check: $\mathbf u_1\cdot\mathbf u_2 = \tfrac12 - \tfrac12 + 0 = 0$.`,
      ),
      practice(
        num(m`The length of $(1, 2, 2)$?`, 3, m`$\sqrt{1 + 4 + 4} = 3$.`),
        num(
          m`The projection of $(2, 3)$ onto $(1, 1)$ is $(p, p)$. What is $p$?`,
          2.5,
          m`$\dfrac{5}{2}(1, 1)$, so $p = 2.5$.`,
        ),
        choose(
          m`Are $(1, 2, 2)$ and $(2, 0, -1)$ orthogonal?`,
          ["yes", "no"],
          0,
          m`$2 + 0 - 2 = 0$.`,
        ),
        num(
          m`Apply Gram–Schmidt to $(1, 0)$, then $(3, 4)$. The second new vector is $(0, q)$. What is $q$?`,
          4,
          m`$(3, 4) - 3(1, 0) = (0, 4)$.`,
        ),
      ),
    ),
    lesson(
      "least-squares",
      "Least squares",
      "Find the best approximate solution of a system that has none, and fit a line to data.",
      read(
        "The closest you can get",
        m`When $A\mathbf x = \mathbf b$ has no solution (more equations than unknowns, usually), find the $\hat{\mathbf x}$ that makes $\|A\mathbf x - \mathbf b\|$ as small as possible. $A\hat{\mathbf x}$ is then the projection of $\mathbf b$ onto $\operatorname{Col}A$, which happens exactly when the error is orthogonal to the columns:
$$A^TA\,\hat{\mathbf x} = A^T\mathbf b \qquad\text{(the normal equations).}$$

**Fitting a line** $y = mx + c$ to points $(x_i, y_i)$: each point gives an equation $mx_i + c = y_i$, so the rows of $A$ are $[x_i\ \ 1]$ and $\mathbf b$ holds the $y_i$. The least-squares line works out to
$$m = \frac{\sum(x_i - \bar x)(y_i - \bar y)}{\sum(x_i - \bar x)^2}, \qquad c = \bar y - m\bar x.$$`,
      ),
      graph(
        "Fit it by eye",
        m`Four points: $(0, 1)$, $(1, 2)$, $(2, 2)$, $(3, 4)$. Move the slope $m$ and intercept $b$ until the line looks like the best fit.`,
        {
          fns: [{ expr: "m*x + b" }],
          params: [
            { name: "m", value: 0.5, min: -1, max: 2 },
            { name: "b", value: 0.5, min: -1, max: 3 },
          ],
          x: [-1, 4],
          y: [-1, 5],
          points: [
            { x: 0, y: 1 },
            { x: 1, y: 2 },
            { x: 2, y: 2 },
            { x: 3, y: 4 },
          ],
        },
        m`Then work out the least-squares answer in the practice below and set the sliders to it.`,
      ),
      practice(
        num(
          m`For the points $(0, 1)$, $(1, 2)$, $(2, 2)$, $(3, 4)$: the least-squares slope?`,
          0.9,
          m`$\bar x = 1.5$, $\bar y = 2.25$. $\sum(x_i - \bar x)(y_i - \bar y) = 4.5$ and $\sum(x_i - \bar x)^2 = 5$, so $m = 0.9$.`,
        ),
        num(m`And the intercept?`, 0.9, m`$c = 2.25 - 0.9(1.5) = 0.9$.`),
        choose(
          m`The least-squares error $\mathbf b - A\hat{\mathbf x}$ is always…`,
          [
            "zero",
            "orthogonal to every column of A",
            "parallel to b",
            "an eigenvector of A",
          ],
          1,
          m`That's exactly what the normal equations say: $A^T(\mathbf b - A\hat{\mathbf x}) = \mathbf 0$.`,
        ),
      ),
    ),
    lesson(
      "svd",
      "Symmetric matrices and the SVD",
      "Use the spectral theorem, classify quadratic forms, and find singular values.",
      read(
        "The best-behaved matrices",
        m`The **spectral theorem**: a real **symmetric** matrix ($A^T = A$) has real eigenvalues and orthogonal eigenvectors, so $A = QDQ^T$ with $Q$ orthogonal ($Q^{-1} = Q^T$).

A **quadratic form** $\mathbf x^TA\mathbf x$, like $3x^2 + 2xy + 3y^2$ with $A = \begin{bmatrix} 3 & 1 \\ 1 & 3 \end{bmatrix}$, is **positive definite** (positive for every $\mathbf x \ne \mathbf 0$) exactly when every eigenvalue of $A$ is positive.

**Every** matrix, even a non-square one, has a **singular value decomposition**
$$A = U\Sigma V^T,$$
with $U$ and $V$ orthogonal and $\Sigma$ diagonal. The **singular values** $\sigma_1 \ge \sigma_2 \ge \dots \ge 0$ are the square roots of the eigenvalues of $A^TA$. Geometrically: rotate ($V^T$), stretch along the axes ($\Sigma$), rotate again ($U$). The unit circle becomes an ellipse whose semi-axes are the singular values.`,
      ),
      graph(
        "Singular values you can see",
        m`The unit circle after the symmetric matrix $\begin{bmatrix} a & b \\ b & c \end{bmatrix}$. The ellipse's semi-axes are the singular values (here, the sizes of the eigenvalues), along the eigenvectors.`,
        {
          fns: [
            {
              expr: "a*cos(t) + b*sin(t)",
              expr2: "b*cos(t) + c*sin(t)",
              kind: "param",
              t: [0, 6.2832],
            },
            {
              expr: "cos(t)",
              expr2: "sin(t)",
              kind: "param",
              t: [0, 6.2832],
              color: "#b9b5ab",
            },
          ],
          params: [
            { name: "a", value: 2, min: -3, max: 3 },
            { name: "b", value: 1, min: -3, max: 3 },
            { name: "c", value: 2, min: -3, max: 3 },
          ],
          x: [-4, 4],
          y: [-2.5, 2.5],
        },
        m`At $a = c = 2$, $b = 1$ the eigenvalues are 3 and 1: the ellipse reaches 3 along $y = x$ and 1 along $y = -x$.`,
      ),
      practice(
        num(
          m`The larger singular value of $\begin{bmatrix} 3 & 0 \\ 0 & -2 \end{bmatrix}$?`,
          3,
          m`$A^TA = \begin{bmatrix} 9 & 0 \\ 0 & 4 \end{bmatrix}$: singular values 3 and 2.`,
        ),
        num(
          m`The larger singular value of $\begin{bmatrix} 0 & 2 \\ 0 & 0 \end{bmatrix}$?`,
          2,
          m`$A^TA = \begin{bmatrix} 0 & 0 \\ 0 & 4 \end{bmatrix}$: $\sigma_1 = 2$ (even though both eigenvalues of $A$ are 0).`,
        ),
        choose(
          m`Is $3x^2 + 2xy + 3y^2$ positive definite?`,
          ["yes", "no"],
          0,
          m`Its matrix $\begin{bmatrix} 3 & 1 \\ 1 & 3 \end{bmatrix}$ has eigenvalues 4 and 2, both positive.`,
        ),
      ),
    ),
  ],
};
