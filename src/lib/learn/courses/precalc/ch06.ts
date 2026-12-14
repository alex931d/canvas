import {
  chapter,
  chapterTest,
  choose,
  example,
  lesson,
  num,
  practice,
  quiz,
  read,
} from "../../types";

const m = String.raw;
const deg = Math.PI / 180;

/** Chapter 6: trigonometry of angles and triangles. */
export const CH6 = chapter(
  "triangle-trig",
  "Trigonometric functions: right triangles",
  "Angles in degrees and radians, arc length, the trig ratios of right triangles and any angle, and the laws of sines and cosines for solving any triangle.",

  lesson(
    "angle-measure",
    "Angle measure",
    "Convert between degrees and radians, and find arc lengths, sector areas and angular speeds.",
    read(
      "Degrees and radians",
      m`An **angle** is made by rotating a ray about its starting point. In **standard position** its vertex is at the origin and it starts along the positive $x$-axis; anticlockwise rotations are positive, clockwise negative.

You already know **degrees**: a full turn is $360^\circ$. Mathematics prefers a more natural unit. Draw a circle of radius 1 centred at the vertex: the angle's **radian** measure is the length of the arc it cuts off. A full turn cuts off the whole circumference, $2\pi$, so
$$360^\circ = 2\pi \text{ rad}, \qquad 180^\circ = \pi \text{ rad}.$$
To convert, multiply by $\dfrac{\pi}{180}$ (degrees to radians) or $\dfrac{180}{\pi}$ (radians to degrees). One radian is about $57.3^\circ$.

Worth knowing by heart: $90^\circ = \tfrac\pi2$, $60^\circ = \tfrac\pi3$, $45^\circ = \tfrac\pi4$, $30^\circ = \tfrac\pi6$, and $270^\circ = \tfrac{3\pi}2$.

When no unit is written, an angle is in radians.`,
    ),
    read(
      "Arc length and sector area",
      m`Radians make circle formulas simple. In a circle of radius $r$, an angle of $\theta$ radians at the centre cuts off an arc of length
$$s = r\theta,$$
because the arc is the fraction $\tfrac{\theta}{2\pi}$ of the circumference $2\pi r$. The slice of the disc (the **sector**) has area
$$A = \tfrac12 r^2\theta,$$
the same fraction of $\pi r^2$.

These formulas need $\theta$ in **radians**. With degrees you'd have to carry a factor of $\tfrac{\pi}{180}$ around everywhere, which is one reason radians are the natural choice.

Two angles in standard position are **coterminal** if they end on the same ray: they differ by a multiple of $360^\circ$ (or $2\pi$). $30^\circ$, $390^\circ$ and $-330^\circ$ are all coterminal.`,
    ),
    read(
      "Circular motion",
      m`A point moving round a circle of radius $r$ can be described by two speeds:
- **angular speed** $\omega = \dfrac{\theta}{t}$: the angle swept out per unit time (radians per second, or revolutions per minute);
- **linear speed** $v = \dfrac{s}{t}$: the distance travelled along the arc per unit time.

Since $s = r\theta$, they're related by
$$v = r\omega.$$
Every point on a spinning wheel has the same angular speed, but points farther from the centre move faster. A bicycle wheel of radius 0.35 m turning at 3 revolutions per second has $\omega = 3 \cdot 2\pi = 6\pi$ rad/s, so the bike moves at $v = 0.35 \cdot 6\pi \approx 6.6$ m/s, about 24 km/h.`,
    ),
    example(
      "Arc and sector",
      m`A circle has radius 10 cm. Find the arc length and sector area for a central angle of $72^\circ$.`,
      m`Convert: $72^\circ = 72 \cdot \tfrac{\pi}{180} = \tfrac{2\pi}5$ radians.`,
      m`Arc: $s = 10 \cdot \tfrac{2\pi}5 = 4\pi \approx 12.57$ cm.`,
      m`Sector: $A = \tfrac12(100)\tfrac{2\pi}{5} = 20\pi \approx 62.83$ cm².`,
    ),
    practice(
      num(
        m`Convert $150^\circ$ to radians (decimal).`,
        150 * deg,
        m`$\tfrac{5\pi}6 \approx 2.618$.`,
        { tol: 0.002 },
      ),
      num(
        m`Convert $\tfrac{7\pi}{4}$ radians to degrees.`,
        315,
        m`$\tfrac74 \cdot 180 = 315$.`,
        { unit: "°" },
      ),
      num(
        m`Arc length on a circle of radius 6 for a central angle of 2 radians?`,
        12,
        m`$s = r\theta = 12$.`,
      ),
      num(
        m`A wheel of radius 0.5 m spins at 4 rad/s. Linear speed of its rim? (m/s)`,
        2,
        m`$v = r\omega = 2$.`,
        { unit: "m/s" },
      ),
    ),
    quiz(
      num(
        m`Convert $1$ radian to degrees (1 decimal place).`,
        180 / Math.PI,
        m`$\tfrac{180}\pi \approx 57.3$.`,
        { tol: 0.06 },
      ),
      choose(
        m`Which angle is coterminal with $100^\circ$?`,
        [m`$-260^\circ$`, m`$260^\circ$`, m`$-100^\circ$`, m`$280^\circ$`],
        0,
        m`$100 - 360 = -260$.`,
      ),
      num(
        m`Sector area for $r = 4$ and $\theta = \tfrac\pi2$? (decimal)`,
        4 * Math.PI,
        m`$\tfrac12 \cdot 16 \cdot \tfrac\pi2 = 4\pi \approx 12.566$.`,
        { tol: 0.005 },
      ),
      num(
        m`An arc of length 15 on a circle of radius 5 subtends what angle (radians)?`,
        3,
        m`$\theta = s/r$.`,
      ),
    ),
  ),

  lesson(
    "right-triangle-trig",
    "Trigonometry of right triangles and any angle",
    "Use sine, cosine and tangent in right triangles, solve them, and evaluate the trig functions of any angle.",
    read(
      "The ratios",
      m`In a right triangle with an acute angle $\theta$, name the sides relative to $\theta$: the **hypotenuse** (opposite the right angle), the side **opposite** $\theta$, and the side **adjacent** to it. Then
$$\sin\theta = \frac{\text{opp}}{\text{hyp}} \qquad \cos\theta = \frac{\text{adj}}{\text{hyp}} \qquad \tan\theta = \frac{\text{opp}}{\text{adj}}$$
(plus their reciprocals csc, sec and cot). The memory aid **SOH-CAH-TOA** packs all three in.

These ratios depend only on the **angle**, not on the size of the triangle: similar triangles have the same ratios. That's what makes them useful. And they agree with last chapter's unit-circle definitions: put the triangle in the unit circle with hypotenuse 1, and the opposite and adjacent sides are exactly the $y$ and $x$ coordinates.

The special triangles give exact values: the $45^\circ$–$45^\circ$–$90^\circ$ triangle has sides $1, 1, \sqrt2$, and the $30^\circ$–$60^\circ$–$90^\circ$ triangle has sides $1, \sqrt3, 2$. So $\sin 30^\circ = \tfrac12$, $\cos 30^\circ = \tfrac{\sqrt3}2$, $\tan 45^\circ = 1$, $\tan 60^\circ = \sqrt3$.`,
    ),
    read(
      "Solving right triangles",
      m`To **solve** a triangle means to find all its sides and angles. For a right triangle you need two pieces of information besides the right angle, at least one of them a side.

- **An angle and a side**: pick the ratio that links the side you know to the one you want. With a $35^\circ$ angle and hypotenuse 20, the opposite side is $20\sin 35^\circ \approx 11.47$ and the adjacent is $20\cos 35^\circ \approx 16.38$.
- **Two sides**: find the third with Pythagoras, and the angles with an **inverse** trig function (next lesson in depth): if $\tan\theta = \tfrac34$, then $\theta = \tan^{-1}\tfrac34 \approx 36.87^\circ$.

Surveying and navigation problems use **angles of elevation** (looking up from the horizontal) and **angles of depression** (looking down). Standing 50 m from a tree, if the top is at an angle of elevation of $40^\circ$, the tree's height is $50\tan 40^\circ \approx 42$ m above eye level.`,
    ),
    read(
      "Any angle",
      m`To go beyond acute angles, put the angle $\theta$ in standard position and pick any point $(x, y)$ on its terminal side, at distance $r = \sqrt{x^2 + y^2}$ from the origin. Then
$$\sin\theta = \frac yr \qquad \cos\theta = \frac xr \qquad \tan\theta = \frac yx.$$
For acute angles this matches the right-triangle definition, and with $r = 1$ it's the unit circle again.

To evaluate one exactly, use the **reference angle** $\bar\theta$: the acute angle between the terminal side and the $x$-axis. The value is the trig function of $\bar\theta$, with the sign for the quadrant (All Students Take Calculus, as before):
$$\sin 150^\circ = +\sin 30^\circ = \tfrac12 \qquad \cos 225^\circ = -\cos 45^\circ = -\tfrac{\sqrt2}2 \qquad \tan 300^\circ = -\tan 60^\circ = -\sqrt3.$$

One more useful fact: a triangle with sides $a$ and $b$ and the angle $C$ between them has **area** $\tfrac12ab\sin C$, since $b\sin C$ is the height above side $a$.`,
    ),
    example(
      "Height of a building",
      m`From 80 m away, the angle of elevation to the top of a building is $52^\circ$. How tall is it (ignore your height)?`,
      m`The 80 m is adjacent to the angle and the height is opposite: $\tan 52^\circ = \dfrac{h}{80}$.`,
      m`$h = 80\tan 52^\circ \approx 80(1.2799) \approx 102.4$ m.`,
    ),
    practice(
      num(
        m`In a right triangle, the hypotenuse is 10 and one angle is $30^\circ$. How long is the side opposite it?`,
        5,
        m`$10\sin 30^\circ = 5$.`,
      ),
      num(
        m`The legs of a right triangle are 3 and 4. The angle opposite the side 3, in degrees (2 decimal places)?`,
        Math.atan(3 / 4) / deg,
        m`$\tan^{-1}\tfrac34 \approx 36.87^\circ$.`,
        { tol: 0.006, unit: "°" },
      ),
      num(m`$\cos 120^\circ = ?$`, -0.5, m`Reference $60^\circ$, quadrant II.`),
      num(
        m`Area of a triangle with sides 6 and 8 and an included angle of $30^\circ$?`,
        12,
        m`$\tfrac12 \cdot 6 \cdot 8 \cdot \tfrac12 = 12$.`,
      ),
    ),
    quiz(
      num(
        m`$\tan 60^\circ = ?$ (decimal)`,
        Math.sqrt(3),
        m`$\sqrt3 \approx 1.732$.`,
        { tol: 0.002 },
      ),
      num(m`$\sin 330^\circ = ?$`, -0.5, m`Reference $30^\circ$, quadrant IV.`),
      num(
        m`A 12 m ladder leans against a wall at $70^\circ$ to the ground. How high up the wall does it reach? (m, 2 decimal places)`,
        12 * Math.sin(70 * deg),
        m`$12\sin 70^\circ \approx 11.28$.`,
        { tol: 0.006, unit: "m" },
      ),
      choose(
        m`The point $(-3, 4)$ is on the terminal side of $\theta$. What is $\cos\theta$?`,
        [m`$-\tfrac35$`, m`$\tfrac35$`, m`$-\tfrac45$`, m`$-\tfrac34$`],
        0,
        m`$r = 5$, so $\cos\theta = \tfrac{-3}{5}$.`,
      ),
    ),
  ),

  lesson(
    "law-of-sines-cosines",
    "The laws of sines and cosines",
    "Solve any triangle with the law of sines or the law of cosines, including the ambiguous case.",
    read(
      "Beyond right triangles",
      m`Right-triangle trig needs a right angle. For an **oblique** triangle (no right angle) we need two new tools. Label the angles $A$, $B$, $C$ and the sides opposite them $a$, $b$, $c$.

A triangle is determined (up to the ambiguous case below) by three pieces of information, as long as one is a side:
- **ASA** or **AAS**: two angles and a side;
- **SSA**: two sides and an angle opposite one of them;
- **SAS**: two sides and the angle between them;
- **SSS**: three sides.

The first two call for the law of sines, the last two for the law of cosines. (Three angles alone don't fix the size: similar triangles share them.)`,
    ),
    read(
      "The law of sines",
      m`Drop a perpendicular from $C$ to side $c$. Its length is both $b\sin A$ and $a\sin B$, so $\dfrac{a}{\sin A} = \dfrac{b}{\sin B}$. Doing the same from another corner gives the full

**Law of sines.**
$$\frac{a}{\sin A} = \frac{b}{\sin B} = \frac{c}{\sin C}.$$

With two angles known, the third is $180^\circ$ minus their sum, and each missing side comes from one proportion.

**The ambiguous case (SSA).** Given $a$, $b$ and $A$, the law gives $\sin B$, but a sine value corresponds to two angles, $B$ and $180^\circ - B$. Both might work, giving **two** triangles; or only one fits (if the angles would add past $180^\circ$); or $\sin B > 1$ and there's **no** triangle at all. Picture swinging side $a$ from $C$: it may reach the base line twice, once, or not at all. Always check the second angle.`,
    ),
    read(
      "The law of cosines",
      m`For SAS and SSS, the law of sines has nothing to start from. Instead use the

**Law of cosines.**
$$c^2 = a^2 + b^2 - 2ab\cos C$$
(and the same with the letters cycled). It's Pythagoras with a correction term: when $C = 90^\circ$, $\cos C = 0$ and it **is** Pythagoras. A bigger angle $C$ has a negative cosine, which makes $c$ longer, as it should.

- **SAS**: plug in to get the third side directly.
- **SSS**: rearrange to find an angle, $\cos C = \dfrac{a^2 + b^2 - c^2}{2ab}$. Find the **largest** angle first (opposite the longest side): cosine handles obtuse angles cleanly, and afterwards the others are acute, so the law of sines can finish safely.

For the area from three sides there's **Heron's formula**: with $s = \tfrac12(a + b + c)$, the area is $\sqrt{s(s - a)(s - b)(s - c)}$.`,
    ),
    example(
      "SAS with the law of cosines",
      m`Two sides of a triangle are 5 and 8, with a $60^\circ$ angle between them. Find the third side.`,
      m`$c^2 = 25 + 64 - 2(5)(8)\cos 60^\circ = 89 - 40 = 49$.`,
      m`$c = 7$.`,
    ),
    example(
      "AAS with the law of sines",
      m`In triangle $ABC$, $A = 40^\circ$, $B = 60^\circ$ and $a = 10$. Find $b$.`,
      m`$\dfrac{b}{\sin 60^\circ} = \dfrac{10}{\sin 40^\circ}$.`,
      m`$b = \dfrac{10\sin 60^\circ}{\sin 40^\circ} \approx \dfrac{8.660}{0.6428} \approx 13.47$.`,
    ),
    practice(
      num(
        m`$A = 30^\circ$, $B = 45^\circ$, $a = 6$. Find $b$ (2 decimal places).`,
        (6 * Math.sin(45 * deg)) / Math.sin(30 * deg),
        m`$b = \dfrac{6\sin45^\circ}{\sin30^\circ} = 6\sqrt2 \approx 8.49$.`,
        { tol: 0.006 },
      ),
      num(
        m`Sides 3 and 5 with an included angle of $120^\circ$. Third side?`,
        7,
        m`$9 + 25 - 30\cos120^\circ = 34 + 15 = 49$.`,
      ),
      num(
        m`Sides 7, 8 and 13. The largest angle, in degrees?`,
        120,
        m`$\cos C = \dfrac{49 + 64 - 169}{112} = -\tfrac12$, so $C = 120^\circ$.`,
        { tol: 0.01, unit: "°" },
      ),
      choose(
        m`With $a = 3$, $b = 10$ and $A = 40^\circ$, how many triangles are there?`,
        [m`none`, m`one`, m`two`],
        0,
        m`$\sin B = \dfrac{10\sin40^\circ}{3} \approx 2.14 > 1$: side $a$ is too short to reach.`,
      ),
    ),
    quiz(
      choose(
        m`To find a side given two sides and the included angle, use…`,
        [
          m`the law of sines`,
          m`the law of cosines`,
          m`SOH-CAH-TOA`,
          m`Heron's formula`,
        ],
        1,
        m`SAS calls for the law of cosines.`,
      ),
      num(
        m`Area of a triangle with sides 5, 5 and 6 (Heron's formula)?`,
        12,
        m`$s = 8$: $\sqrt{8 \cdot 3 \cdot 3 \cdot 2} = \sqrt{144} = 12$.`,
      ),
      num(
        m`$A = 50^\circ$ and $B = 70^\circ$. What is $C$?`,
        60,
        m`$180 - 120$.`,
        { unit: "°" },
      ),
      choose(
        m`In the law of cosines, if $C = 90^\circ$, it becomes…`,
        [
          m`the law of sines`,
          m`Pythagoras' theorem`,
          m`Heron's formula`,
          m`nothing useful`,
        ],
        1,
        m`$\cos 90^\circ = 0$ leaves $c^2 = a^2 + b^2$.`,
      ),
    ),
  ),

  chapterTest(
    "test-triangle-trig",
    "Chapter 6 test",
    m`Ten questions on chapter 6: radians and arcs, right-triangle trigonometry, trig functions of any angle, and the laws of sines and cosines.

No hints and no AI help. A calculator is fine (in **degree** mode where the question uses degrees). Answer everything, check it all at once, and score 70% to pass.`,
    num(
      m`Convert $240^\circ$ to radians (decimal).`,
      240 * deg,
      m`$\tfrac{4\pi}3 \approx 4.189$.`,
      { tol: 0.002 },
    ),
    num(
      m`An arc on a circle of radius 9 subtends $40^\circ$. Its length (2 decimal places)?`,
      9 * 40 * deg,
      m`$9 \cdot \tfrac{2\pi}9 = 2\pi \approx 6.28$.`,
      { tol: 0.006 },
    ),
    num(
      m`A merry-go-round turns at 2 revolutions per minute. A child sits 3 m from the centre. Linear speed in m/min (2 decimal places)?`,
      3 * 2 * 2 * Math.PI,
      m`$\omega = 4\pi$ rad/min, $v = 3 \cdot 4\pi \approx 37.70$.`,
      { tol: 0.01 },
    ),
    num(
      m`$\sin 45^\circ \cdot \cos 45^\circ = ?$`,
      0.5,
      m`$\tfrac{\sqrt2}{2} \cdot \tfrac{\sqrt2}{2} = \tfrac12$.`,
    ),
    num(
      m`A kite string 60 m long makes $35^\circ$ with the ground. How high is the kite? (m, 2 decimal places)`,
      60 * Math.sin(35 * deg),
      m`$60\sin35^\circ \approx 34.41$.`,
      { tol: 0.006 },
    ),
    num(m`$\tan 135^\circ = ?$`, -1, m`Reference $45^\circ$, quadrant II.`),
    choose(
      m`$(5, -12)$ is on the terminal side of $\theta$. $\sin\theta = ?$`,
      [
        m`$-\tfrac{12}{13}$`,
        m`$\tfrac{12}{13}$`,
        m`$-\tfrac{5}{13}$`,
        m`$-\tfrac{12}{5}$`,
      ],
      0,
      m`$r = 13$.`,
    ),
    num(
      m`$A = 35^\circ$, $C = 75^\circ$, $c = 20$. Find $a$ (2 decimal places).`,
      (20 * Math.sin(35 * deg)) / Math.sin(75 * deg),
      m`$a = \dfrac{20\sin35^\circ}{\sin75^\circ} \approx 11.88$.`,
      { tol: 0.006 },
    ),
    num(
      m`Sides 4 and 6 with an included angle of $90^\circ$. Third side (2 decimal places)?`,
      Math.sqrt(52),
      m`$\sqrt{16 + 36} \approx 7.21$.`,
      { tol: 0.006 },
    ),
    num(
      m`Sides 5, 6 and 7. The smallest angle, in degrees (2 decimal places)?`,
      Math.acos((36 + 49 - 25) / (2 * 6 * 7)) / deg,
      m`Opposite the side 5: $\cos A = \dfrac{36 + 49 - 25}{84} = \tfrac57$, so $A \approx 44.42^\circ$.`,
      { tol: 0.006 },
    ),
  ),
);
