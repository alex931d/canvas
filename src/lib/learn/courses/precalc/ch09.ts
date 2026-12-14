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

/** Chapter 9: systems of equations and matrices. */
export const CH9 = chapter(
  "systems-matrices",
  "Systems of equations and matrices",
  "Solving several equations at once, by hand and with matrices; matrix arithmetic and inverses; determinants and Cramer's rule.",

  lesson(
    "linear-systems",
    "Systems of linear equations",
    "Solve systems in two and three variables by substitution and elimination, and recognise when there are no or infinitely many solutions.",
    read(
      "Several equations at once",
      m`A **system of equations** is a set of equations in the same variables, and a **solution** satisfies all of them at the same time. Systems appear whenever a problem has several unknowns tied together by several facts: mixtures, prices, flows, forces.

For two linear equations in $x$ and $y$, each equation is a line, and a solution is a point on both lines. Two lines can:
- **cross once**: exactly one solution;
- be **parallel**: no solution (the system is **inconsistent**);
- **coincide**: infinitely many solutions (the system is **dependent**).

Those are the only possibilities, and the same holds for linear systems of any size: exactly one, none, or infinitely many. Never exactly two.`,
    ),
    read(
      "Substitution and elimination",
      m`**Substitution**: solve one equation for one variable and substitute into the other. Best when a variable is already nearly alone.
$$\begin{aligned} y &= 2x - 1 \\ 3x + 2y &= 12 \end{aligned} \quad\Rightarrow\quad 3x + 2(2x - 1) = 12 \;\Rightarrow\; x = 2,\ y = 3.$$

**Elimination**: multiply the equations by numbers that make one variable's coefficients opposites, then add, so that variable cancels.
$$\begin{aligned} 2x + 3y &= 7 \\ 5x - 3y &= 7 \end{aligned} \quad\Rightarrow\quad 7x = 14 \;\Rightarrow\; x = 2,\ y = 1.$$

If elimination ends in something like $0 = 5$, the system is inconsistent (no solution). If it ends in $0 = 0$, the equations are dependent: describe the infinitely many solutions with a **parameter**, for example $x = t$, $y = \tfrac{6 - 2t}{3}$.`,
    ),
    read(
      "Three variables",
      m`With three unknowns, each linear equation is a **plane** in space, and the solution is where all three meet: a single point, a line of points, or nothing.

The systematic method is to reach **triangular form**, where the last equation has one variable, the one above has two, and so on:
$$\begin{aligned} x - y + z &= 2 \\ y + 2z &= 5 \\ z &= 2 \end{aligned}$$
Then **back-substitute**: $z = 2$, so $y = 1$, so $x = 1$.

To get there, use elimination with the same three moves you'd use on any equations: add a multiple of one equation to another, multiply an equation by a non-zero number, or swap two equations. None of these changes the solutions. Eliminate $x$ from the second and third equations using the first, then eliminate $y$ from the third using the second.

**Modelling**: a theatre sells adult, child and senior tickets for 12, 6 and 8 dollars; 200 tickets bring in 1840 dollars, and there are twice as many child tickets as senior ones. With $a$, $c$, $s$ for the counts: $a + c + s = 200$, $12a + 6c + 8s = 1840$, $c = 2s$. Three equations, three unknowns.`,
    ),
    graph(
      "One, none, or infinitely many",
      m`The lines $y = 2x - 1$ (teal) and $y = mx + b$ (grey). Where they cross is the system's solution.`,
      {
        fns: [{ expr: "2x - 1" }, { expr: "m*x + b", color: "#b9b5ab" }],
        params: [
          { name: "m", value: -1, min: -3, max: 3 },
          { name: "b", value: 5, min: -4, max: 6 },
        ],
        x: [-5, 6],
        y: [-5, 8],
      },
      m`Set $m = 2$: the lines are parallel and there's no solution, unless also $b = -1$, when they're the same line.`,
    ),
    example(
      "Elimination",
      m`Solve $3x + 2y = 16$, $\;2x - 3y = -11$.`,
      m`Multiply the first by 3 and the second by 2: $9x + 6y = 48$ and $4x - 6y = -22$.`,
      m`Add: $13x = 26$, so $x = 2$.`,
      m`Back into the first: $6 + 2y = 16$, so $y = 5$. Check in the second: $4 - 15 = -11$. ✓`,
    ),
    practice(
      num(
        m`Solve $x + y = 10$, $x - y = 4$. What is $x$?`,
        7,
        m`Add: $2x = 14$.`,
      ),
      num(
        m`Solve $y = 3x$, $2x + y = 15$. What is $y$?`,
        9,
        m`$5x = 15$, $x = 3$, $y = 9$.`,
      ),
      choose(
        m`How many solutions does $2x - y = 3$, $\;-4x + 2y = 1$ have?`,
        [m`one`, m`none`, m`infinitely many`],
        1,
        m`Doubling the first gives $4x - 2y = 6$; adding to the second gives $0 = 7$.`,
      ),
      num(
        m`Solve $x + y + z = 6$, $\;y + z = 5$, $\;z = 3$. What is $x$?`,
        1,
        m`$z = 3$, $y = 2$, $x = 1$.`,
      ),
    ),
    quiz(
      num(
        m`Solve $2x + y = 8$, $x - y = 1$. What is $y$?`,
        2,
        m`$3x = 9$, $x = 3$, $y = 2$.`,
      ),
      choose(
        m`Elimination ends with $0 = 0$. The system has…`,
        [m`no solution`, m`exactly one solution`, m`infinitely many solutions`],
        2,
        m`The equations are dependent.`,
      ),
      num(
        m`Coffee at 8 dollars/kg is mixed with coffee at 12 dollars/kg to make 10 kg at 9 dollars/kg. How many kg of the cheaper coffee?`,
        7.5,
        m`$x + y = 10$ and $8x + 12y = 90$: $8x + 12(10 - x) = 90$, so $x = 7.5$.`,
        { unit: "kg" },
      ),
      choose(
        m`Can a linear system have exactly two solutions?`,
        [m`Yes`, m`No`],
        1,
        m`One, none or infinitely many.`,
      ),
    ),
  ),

  lesson(
    "gaussian-elimination",
    "Matrices and Gaussian elimination",
    "Write a system as an augmented matrix and solve it by row operations.",
    read(
      "Systems as matrices",
      m`Elimination only ever changes the **coefficients**; the variable names just come along for the ride. So we can drop them and keep a rectangle of numbers, a **matrix**. The system
$$\begin{aligned} x + 2y - z &= 4 \\ 2x + 5y + z &= 15 \\ -x + y + 3z &= 9 \end{aligned} \qquad\text{becomes}\qquad \left[\begin{array}{ccc|c} 1 & 2 & -1 & 4 \\ 2 & 5 & 1 & 15 \\ -1 & 1 & 3 & 9 \end{array}\right],$$
its **augmented matrix**. Each row is an equation; the bar separates the coefficients from the constants. A matrix with $m$ rows and $n$ columns has **dimension** $m \times n$.

The three elimination moves become **elementary row operations**:
1. add a multiple of one row to another;
2. multiply a row by a non-zero constant;
3. swap two rows.

Notation like $R_2 - 2R_1 \to R_2$ means "replace row 2 by row 2 minus twice row 1".`,
    ),
    read(
      "Row-echelon form",
      m`The goal of **Gaussian elimination** is **row-echelon form**:
- the first non-zero number in each row (its **leading entry**) is 1;
- each leading entry is to the right of the one above it;
- any rows of all zeros are at the bottom.

That's the matrix version of triangular form, ready for back-substitution. Work **column by column**: get a leading 1 at the top of the first column, then zeros below it, then move to the second column, one row down, and repeat.

Going further, to **reduced row-echelon form** (zeros above each leading 1 as well) is **Gauss–Jordan elimination**. Then the answer can be read straight off, with no back-substitution:
$$\left[\begin{array}{ccc|c} 1 & 0 & 0 & 1 \\ 0 & 1 & 0 & 2 \\ 0 & 0 & 1 & 3 \end{array}\right] \;\text{means}\; x = 1,\ y = 2,\ z = 3.$$`,
    ),
    read(
      "Reading the outcome",
      m`The echelon form tells you which of the three cases you're in:
- a row $[\,0\ \ 0\ \ 0 \mid c\,]$ with $c \ne 0$ says $0 = c$: **no solution**;
- otherwise, if every variable has a leading 1 in its column: **exactly one solution**;
- otherwise some variable has no leading entry. It's a **free variable**: set it equal to a parameter $t$ and solve for the others in terms of $t$. **Infinitely many solutions.**

For example, ending at
$$\left[\begin{array}{ccc|c} 1 & 0 & -2 & 1 \\ 0 & 1 & 3 & 4 \\ 0 & 0 & 0 & 0 \end{array}\right]$$
means $z$ is free. With $z = t$: $x = 1 + 2t$, $y = 4 - 3t$. Each value of $t$ gives one solution.

This is exactly how computers solve systems, even with thousands of equations.`,
    ),
    example(
      "Solve by row reduction",
      m`Solve the system with augmented matrix $\left[\begin{array}{cc|c} 1 & 2 & 5 \\ 3 & 4 & 11 \end{array}\right]$.`,
      m`$R_2 - 3R_1 \to R_2$: $\left[\begin{array}{cc|c} 1 & 2 & 5 \\ 0 & -2 & -4 \end{array}\right]$.`,
      m`$-\tfrac12R_2 \to R_2$: $\left[\begin{array}{cc|c} 1 & 2 & 5 \\ 0 & 1 & 2 \end{array}\right]$. So $y = 2$.`,
      m`Back-substitute: $x + 4 = 5$, so $x = 1$.`,
    ),
    practice(
      num(
        m`Row reduction ends at $\left[\begin{array}{cc|c} 1 & 3 & 7 \\ 0 & 1 & 2 \end{array}\right]$. What is $x$?`,
        1,
        m`$y = 2$, $x = 7 - 6 = 1$.`,
      ),
      choose(
        m`A row $[\,0\ \ 0\ \ 0 \mid 4\,]$ appears. The system has…`,
        [m`no solution`, m`one solution`, m`infinitely many`],
        0,
        m`It says $0 = 4$.`,
      ),
      choose(
        m`What is the dimension of $\begin{bmatrix} 1 & 2 & 3 \\ 4 & 5 & 6 \end{bmatrix}$?`,
        [m`$2 \times 3$`, m`$3 \times 2$`, m`$6$`, m`$2 \times 2$`],
        0,
        m`Rows first, then columns.`,
      ),
    ),
    quiz(
      num(
        m`Solve $\left[\begin{array}{cc|c} 2 & 4 & 10 \\ 1 & -1 & -1 \end{array}\right]$. What is $y$?`,
        2,
        m`From the rows: $x + 2y = 5$ and $x - y = -1$; subtract: $3y = 6$.`,
      ),
      choose(
        m`Which is **not** an elementary row operation?`,
        [
          m`swap two rows`,
          m`multiply a row by 0`,
          m`add 3 times row 1 to row 2`,
          m`multiply a row by $-2$`,
        ],
        1,
        m`Multiplying by 0 would destroy the equation.`,
      ),
      choose(
        m`Reduced form $\left[\begin{array}{ccc|c} 1 & 0 & 1 & 2 \\ 0 & 1 & -1 & 3 \\ 0 & 0 & 0 & 0 \end{array}\right]$ has…`,
        [m`no solution`, m`exactly one solution`, m`infinitely many solutions`],
        2,
        m`$z$ is free.`,
      ),
      num(
        m`In that system, with $z = t$, what is $x$ when $t = 5$?`,
        -3,
        m`$x = 2 - t$.`,
      ),
    ),
  ),

  lesson(
    "matrix-algebra",
    "Matrix algebra and inverses",
    "Add and multiply matrices, find the inverse of a matrix, and solve matrix equations.",
    read(
      "Adding and multiplying",
      m`Matrices are useful far beyond systems, so we give them an arithmetic.
- **Equal**: same dimension and the same entries.
- **Sum** $A + B$: add matching entries (same dimension only).
- **Scalar multiple** $cA$: multiply every entry by $c$.

**Matrix multiplication** is less obvious, but it's the definition that makes everything else work. If $A$ is $m \times n$ and $B$ is $n \times k$, then $AB$ is $m \times k$, and its entry in row $i$, column $j$ is **row $i$ of $A$ times column $j$ of $B$**: multiply matching entries and add.
$$\begin{bmatrix} 1 & 2 \\ 3 & 4\end{bmatrix}\begin{bmatrix} 5 \\ 6 \end{bmatrix} = \begin{bmatrix} 1\cdot5 + 2\cdot6 \\ 3\cdot5 + 4\cdot6\end{bmatrix} = \begin{bmatrix} 17 \\ 39 \end{bmatrix}.$$
The **inner** dimensions must match ($n$ and $n$), or the product doesn't exist.

Two surprises: $AB$ and $BA$ are usually **different** (matrix multiplication isn't commutative), and $AB$ can be the zero matrix even when neither $A$ nor $B$ is.`,
    ),
    read(
      "The identity and inverses",
      m`The **identity matrix** $I_n$ has 1s down the main diagonal and 0s elsewhere. It acts like the number 1: $AI = IA = A$.

A square matrix $A$ is **invertible** if there's a matrix $A^{-1}$ with $AA^{-1} = A^{-1}A = I$. For $2 \times 2$ matrices there's a formula:
$$A = \begin{bmatrix} a & b \\ c & d\end{bmatrix} \quad\Rightarrow\quad A^{-1} = \frac{1}{ad - bc}\begin{bmatrix} d & -b \\ -c & a\end{bmatrix},$$
which exists only when $ad - bc \ne 0$. (Swap the diagonal, negate the other two, divide by $ad - bc$.)

For larger matrices, write $[\,A \mid I\,]$ and row-reduce until the left side is $I$; the right side is then $A^{-1}$. If the left side can't be reduced to $I$, $A$ has no inverse.`,
    ),
    read(
      "Matrix equations",
      m`Any linear system can be written as a single **matrix equation** $AX = B$:
$$\begin{aligned} 2x + 5y &= 1 \\ x + 3y &= 0 \end{aligned} \qquad\text{is}\qquad \begin{bmatrix} 2 & 5 \\ 1 & 3\end{bmatrix}\begin{bmatrix} x \\ y\end{bmatrix} = \begin{bmatrix} 1 \\ 0\end{bmatrix}.$$
If $A$ is invertible, multiply both sides **on the left** by $A^{-1}$:
$$X = A^{-1}B.$$
Here $ad - bc = 6 - 5 = 1$, so $A^{-1} = \begin{bmatrix} 3 & -5 \\ -1 & 2\end{bmatrix}$ and $X = \begin{bmatrix} 3 \\ -1\end{bmatrix}$: $x = 3$, $y = -1$.

This is especially handy when you have to solve many systems with the same coefficients and different right-hand sides: compute $A^{-1}$ once, then each solution is one multiplication.`,
    ),
    example(
      "A product",
      m`Find $AB$ for $A = \begin{bmatrix} 1 & 0 & 2 \\ -1 & 3 & 1\end{bmatrix}$ and $B = \begin{bmatrix} 2 & 1 \\ 0 & 1 \\ 1 & 4\end{bmatrix}$.`,
      m`$A$ is $2 \times 3$ and $B$ is $3 \times 2$, so $AB$ is $2 \times 2$.`,
      m`Row 1 · columns: $2 + 0 + 2 = 4$ and $1 + 0 + 8 = 9$.`,
      m`Row 2 · columns: $-2 + 0 + 1 = -1$ and $-1 + 3 + 4 = 6$. So $AB = \begin{bmatrix} 4 & 9 \\ -1 & 6\end{bmatrix}$.`,
    ),
    practice(
      num(
        m`$\begin{bmatrix} 2 & 1 \\ 0 & 3\end{bmatrix}\begin{bmatrix} 4 \\ 5\end{bmatrix}$ has top entry…`,
        13,
        m`$8 + 5 = 13$.`,
      ),
      choose(
        m`$A$ is $3 \times 2$ and $B$ is $3 \times 2$. Is $AB$ defined?`,
        [m`Yes, $3 \times 2$`, m`Yes, $3 \times 3$`, m`No`],
        2,
        m`Inner dimensions 2 and 3 don't match.`,
      ),
      num(
        m`The inverse of $\begin{bmatrix} 4 & 7 \\ 2 & 4\end{bmatrix}$ has top-left entry…`,
        2,
        m`$ad - bc = 2$; top-left is $\tfrac{4}{2} = 2$.`,
      ),
    ),
    quiz(
      num(
        m`$3\begin{bmatrix} 1 & -2 \\ 0 & 4\end{bmatrix}$ has bottom-right entry…`,
        12,
        m`$3 \cdot 4$.`,
      ),
      choose(
        m`For square matrices, is $AB = BA$ always?`,
        [m`Yes`, m`No`],
        1,
        m`Matrix multiplication isn't commutative.`,
      ),
      choose(
        m`Which matrix has no inverse?`,
        [
          m`$\begin{bmatrix} 1 & 2 \\ 2 & 4\end{bmatrix}$`,
          m`$\begin{bmatrix} 1 & 2 \\ 3 & 4\end{bmatrix}$`,
          m`$\begin{bmatrix} 2 & 0 \\ 0 & 2\end{bmatrix}$`,
          m`$\begin{bmatrix} 0 & 1 \\ 1 & 0\end{bmatrix}$`,
        ],
        0,
        m`$ad - bc = 4 - 4 = 0$.`,
      ),
      num(
        m`Solve $\begin{bmatrix} 1 & 1 \\ 0 & 2\end{bmatrix}X = \begin{bmatrix} 5 \\ 4\end{bmatrix}$. What is the first entry of $X$?`,
        3,
        m`$2y = 4$, $y = 2$, $x = 3$.`,
      ),
    ),
  ),

  lesson(
    "determinants",
    "Determinants and Cramer's rule",
    "Compute 2×2 and 3×3 determinants and use them to solve systems and find areas.",
    read(
      "The determinant",
      m`Every square matrix has a number attached to it, its **determinant**, which tells you (among other things) whether it's invertible. For a $2 \times 2$ matrix:
$$\det\begin{bmatrix} a & b \\ c & d\end{bmatrix} = \begin{vmatrix} a & b \\ c & d\end{vmatrix} = ad - bc.$$
That's the number in the denominator of the inverse formula, so: **$A$ is invertible exactly when $\det A \ne 0$.** The same is true for square matrices of any size.

For a $3 \times 3$ matrix, **expand along the first row**: each entry times the determinant of the $2 \times 2$ matrix left when you cross out its row and column (its **minor**), with signs $+, -, +$:
$$\begin{vmatrix} a & b & c \\ d & e & f \\ g & h & i\end{vmatrix} = a\begin{vmatrix} e & f \\ h & i\end{vmatrix} - b\begin{vmatrix} d & f \\ g & i\end{vmatrix} + c\begin{vmatrix} d & e \\ g & h\end{vmatrix}.$$
You can expand along any row or column using the checkerboard of signs, so pick one with zeros in it to save work.`,
    ),
    read(
      "Cramer's rule",
      m`Determinants give a formula for the solution of a system with as many equations as unknowns. For $ax + by = r$, $cx + dy = s$, let $D$ be the coefficient determinant, and $D_x$, $D_y$ the determinants you get by replacing the $x$ column or the $y$ column with the constants:
$$D = \begin{vmatrix} a & b \\ c & d\end{vmatrix}, \quad D_x = \begin{vmatrix} r & b \\ s & d\end{vmatrix}, \quad D_y = \begin{vmatrix} a & r \\ c & s\end{vmatrix}.$$
If $D \ne 0$, then
$$x = \frac{D_x}{D}, \qquad y = \frac{D_y}{D}.$$
The same pattern works for three equations in three unknowns. If $D = 0$, Cramer's rule doesn't apply: the system has no solution or infinitely many, and elimination will tell you which.

Cramer's rule is elegant and handy for small systems or when you only need one variable; for big systems, elimination is far less work.`,
    ),
    read(
      "Determinants and area",
      m`The determinant also measures **area**. The triangle with vertices $(x_1, y_1)$, $(x_2, y_2)$, $(x_3, y_3)$ has area
$$\text{Area} = \pm\frac12\begin{vmatrix} x_1 & y_1 & 1 \\ x_2 & y_2 & 1 \\ x_3 & y_3 & 1\end{vmatrix},$$
with the sign chosen to make the area positive. And the parallelogram formed by the vectors $\langle a, c\rangle$ and $\langle b, d\rangle$ has area $|ad - bc|$.

A consequence: three points lie on one line exactly when that determinant is **zero** (the "triangle" has no area). Geometrically, $\det A = 0$ means the matrix flattens the plane onto a line, which is why it can't be undone and has no inverse.`,
    ),
    example(
      "A 3×3 determinant",
      m`Find $\begin{vmatrix} 2 & 0 & 1 \\ 1 & 3 & -1 \\ 0 & 4 & 2\end{vmatrix}$.`,
      m`Along row 1: $2\begin{vmatrix} 3 & -1 \\ 4 & 2\end{vmatrix} - 0 + 1\begin{vmatrix} 1 & 3 \\ 0 & 4\end{vmatrix}$.`,
      m`$= 2(6 + 4) + 1(4 - 0) = 20 + 4 = 24$.`,
    ),
    practice(
      num(
        m`$\begin{vmatrix} 5 & 2 \\ 3 & 4\end{vmatrix} = ?$`,
        14,
        m`$20 - 6$.`,
      ),
      num(
        m`Use Cramer's rule on $2x + y = 7$, $x - y = -1$. What is $x$?`,
        2,
        m`$D = -3$, $D_x = \begin{vmatrix} 7 & 1 \\ -1 & -1\end{vmatrix} = -6$, so $x = 2$.`,
      ),
      num(
        m`$\begin{vmatrix} 1 & 2 & 3 \\ 0 & 4 & 5 \\ 0 & 0 & 6\end{vmatrix} = ?$`,
        24,
        m`Expand down the first column: $1 \cdot (24 - 0) = 24$.`,
      ),
    ),
    quiz(
      num(
        m`For what $k$ is $\begin{bmatrix} 2 & k \\ 3 & 6\end{bmatrix}$ not invertible?`,
        4,
        m`$12 - 3k = 0$.`,
      ),
      num(
        m`Area of the triangle with vertices $(0, 0)$, $(4, 0)$, $(0, 3)$?`,
        6,
        m`$\tfrac12 \cdot 4 \cdot 3$, or the determinant formula.`,
      ),
      num(
        m`Cramer's rule on $3x + 2y = 12$, $x + 4y = 14$: $y = ?$`,
        3,
        m`$D = 10$, $D_y = 42 - 12 = 30$.`,
      ),
      choose(
        m`If $D = 0$ for a square system, Cramer's rule…`,
        [
          m`gives $x = 0$`,
          m`doesn't apply: no solution or infinitely many`,
          m`gives the unique solution`,
        ],
        1,
        m`Use elimination to decide which.`,
      ),
    ),
  ),

  chapterTest(
    "test-systems-matrices",
    "Chapter 9 test",
    m`Ten questions on chapter 9: solving linear systems, row reduction, matrix arithmetic and inverses, determinants and Cramer's rule.

No hints and no AI help. Answer everything, check it all at once, and score 70% to pass. You can try again as often as you like.`,
    num(
      m`Solve $4x - y = 9$, $x + y = 6$. What is $x$?`,
      3,
      m`Add: $5x = 15$.`,
    ),
    choose(
      m`$x + 2y = 4$ and $3x + 6y = 12$ have…`,
      [m`no solution`, m`one solution`, m`infinitely many solutions`],
      2,
      m`The second is 3 times the first.`,
    ),
    num(
      m`Solve $x + y + z = 9$, $\;2y - z = 3$, $\;z = 3$. What is $x$?`,
      3,
      m`$y = 3$, then $x = 3$.`,
    ),
    num(
      m`Reduce $\left[\begin{array}{cc|c} 1 & -2 & -3 \\ 2 & 1 & 4\end{array}\right]$. What is $y$?`,
      2,
      m`$R_2 - 2R_1$: $5y = 10$.`,
    ),
    num(
      m`$\begin{bmatrix} 1 & 2 \\ 3 & 0\end{bmatrix}\begin{bmatrix} 2 & 1 \\ 1 & 1\end{bmatrix}$ has top-left entry…`,
      4,
      m`$1 \cdot 2 + 2 \cdot 1$.`,
    ),
    choose(
      m`$A$ is $2 \times 4$ and $B$ is $4 \times 3$. $AB$ is…`,
      [m`$2 \times 3$`, m`$4 \times 4$`, m`$3 \times 2$`, m`undefined`],
      0,
      m`Outer dimensions.`,
    ),
    num(
      m`The inverse of $\begin{bmatrix} 3 & 1 \\ 5 & 2\end{bmatrix}$ has bottom-left entry…`,
      -5,
      m`$ad - bc = 1$; bottom-left is $-c = -5$.`,
    ),
    num(
      m`$\begin{vmatrix} -2 & 3 \\ 4 & 1\end{vmatrix} = ?$`,
      -14,
      m`$-2 - 12$.`,
    ),
    num(
      m`$\begin{vmatrix} 1 & 0 & 2 \\ 0 & 3 & 0 \\ 1 & 0 & 4\end{vmatrix} = ?$`,
      6,
      m`Expand down the middle column: $3(4 - 2) = 6$.`,
    ),
    num(
      m`Cramer's rule on $x + 2y = 8$, $3x - y = 3$: $x = ?$`,
      2,
      m`$D = -7$, $D_x = -8 - 6 = -14$.`,
    ),
  ),
);
