import {
  choose,
  type Course,
  example,
  expr,
  lab,
  lesson,
  num,
  practice,
  read,
  written,
} from "../types";

const m = String.raw;

export const PHYSICS1: Course = {
  id: "physics1",
  title: "Physics I: Mechanics",
  subject: "Physics",
  blurb:
    "Motion, forces, energy, momentum, orbits and oscillations, each with a live experiment to run.",
  level:
    "For a first physics course. You'll need algebra and trigonometry; calculus helps but isn't required.",
  icon: "🪐",
  cover: "lake",
  track: "physics1",
  lessons: [
    lesson(
      "kinematics-1d",
      "Motion in one dimension",
      "Describe motion with position, velocity and acceleration, and solve constant-acceleration problems.",
      read(
        "Position, velocity, acceleration",
        m`**Velocity** is the rate of change of position, $v = \dfrac{dx}{dt}$; **acceleration** is the rate of change of velocity, $a = \dfrac{dv}{dt}$. On a graph of position against time, velocity is the slope; on a velocity–time graph, acceleration is the slope and **displacement is the area**.

With **constant acceleration** (like free fall, $a = -g$ with $g \approx 9.81$ m/s²) four equations do almost everything:
$$v = u + at \qquad s = ut + \tfrac12at^2 \qquad v^2 = u^2 + 2as \qquad s = \tfrac{u + v}{2}\,t$$
where $u$ is the starting velocity and $s$ the displacement. Pick the one that has the three things you know and the one you want.`,
      ),
      lab(
        "Thrown straight up",
        m`A ball thrown up at 15 m/s. Watch the **height** graph (a parabola) and switch to **vertical velocity** (a straight line falling at 9.81 m/s every second, crossing zero at the top).`,
        {
          sim: "projectile",
          params: { speed: 15, angle: 90, height: 0, g: 9.81, drag: 0 },
          graph: "y",
        },
        m`Predict the top height with $v^2 = u^2 + 2as$: $0 = 15^2 - 2(9.81)s$, $s \approx 11.5$ m. Check the lab's highest point.`,
      ),
      example(
        "Braking",
        m`A car at 25 m/s brakes at 5 m/s². How far does it go before stopping?`,
        m`Know $u = 25$, $v = 0$, $a = -5$; want $s$. Use $v^2 = u^2 + 2as$.`,
        m`$0 = 625 - 10s$, so $s = 62.5$ m.`,
      ),
      practice(
        num(
          m`A stone dropped from rest falls for 3 s ($g = 9.81$ m/s²). How far does it fall? (m, 1 decimal place)`,
          44.145,
          m`$s = \tfrac12(9.81)(9) \approx 44.1$ m.`,
          { tol: 0.06, unit: "m" },
        ),
        num(
          m`From rest, a cyclist reaches 12 m/s in 4 s at constant acceleration. Acceleration? (m/s²)`,
          3,
          m`$a = \dfrac{12 - 0}{4} = 3$ m/s².`,
          { unit: "m/s²" },
        ),
        num(
          m`A ball thrown up at 20 m/s ($g = 9.81$): how long until it's back in your hand? (s, 2 decimal places)`,
          40 / 9.81,
          m`It rises for $\tfrac{20}{9.81} \approx 2.04$ s and falls for the same: $4.08$ s.`,
          { tol: 0.01, unit: "s" },
        ),
      ),
    ),
    lesson(
      "projectiles",
      "Vectors and projectile motion",
      "Split motion into horizontal and vertical parts and solve projectile problems.",
      read(
        "Two motions at once",
        m`A projectile's horizontal and vertical motions are **independent**. Launched at speed $v$ and angle $\theta$:
- horizontally, $v_x = v\cos\theta$, constant (no force sideways, ignoring air);
- vertically, $v_y = v\sin\theta - gt$, accelerating down at $g$.

From the ground, the time of flight is $T = \dfrac{2v\sin\theta}{g}$, the range $R = \dfrac{v^2\sin 2\theta}{g}$ and the greatest height $H = \dfrac{(v\sin\theta)^2}{2g}$. Complementary angles ($30^\circ$ and $60^\circ$) give the same range.`,
      ),
      lab(
        "Launch it",
        m`Change the angle and speed, then switch the graph between **horizontal** and **vertical velocity**: the horizontal one is a flat line; the vertical one falls steadily, through zero at the top.`,
        {
          sim: "projectile",
          params: { speed: 18, angle: 40, height: 0, g: 9.81, drag: 0 },
          graph: "vx",
        },
        m`Try $30^\circ$ and then $60^\circ$: same range, different flights. Then try the Moon's gravity.`,
      ),
      example(
        "Off a cliff",
        m`A ball rolls off a 20 m cliff at 8 m/s horizontally ($g = 9.81$). How far from the base does it land?`,
        m`Vertical: from rest, $20 = \tfrac12(9.81)t^2$, so $t = \sqrt{40/9.81} \approx 2.02$ s.`,
        m`Horizontal: $x = 8 \times 2.02 \approx 16.2$ m.`,
      ),
      practice(
        num(
          m`Launched at 20 m/s and $30^\circ$ from the ground ($g = 9.81$). Range? (m, 1 decimal place)`,
          (400 * Math.sin(Math.PI / 3)) / 9.81,
          m`$R = \dfrac{400\sin 60^\circ}{9.81} \approx 35.3$ m.`,
          { tol: 0.06, unit: "m" },
        ),
        num(
          m`Same launch: greatest height? (m, 2 decimal places)`,
          100 / (2 * 9.81),
          m`$v\sin\theta = 10$ m/s, $H = \dfrac{100}{19.62} \approx 5.10$ m.`,
          { tol: 0.01, unit: "m" },
        ),
        choose(
          m`At the top of its flight, a projectile's velocity is…`,
          [
            "zero",
            "horizontal, equal to v cos θ",
            "vertical",
            "equal to its launch speed",
          ],
          1,
          m`Only the vertical part is zero there; the horizontal part never changes.`,
        ),
      ),
    ),
    lesson(
      "newtons-laws",
      "Newton's laws",
      "Draw free-body diagrams and use F = ma.",
      read(
        "Three laws",
        m`1. An object keeps its velocity unless a **net force** acts on it.
2. $\mathbf F_{\text{net}} = m\mathbf a$: the net force (the vector sum of all forces) equals mass times acceleration. Units: $1\text{ N} = 1\text{ kg·m/s}^2$.
3. Forces come in pairs: if A pushes B, B pushes A back equally hard, in the opposite direction, on a **different** object.

**Weight** is $W = mg$, pulling down. A surface pushes back with a **normal force** perpendicular to it. Draw a **free-body diagram** (one object, every force on it), choose axes, and apply $F = ma$ along each.`,
      ),
      lab(
        "Falling with air resistance",
        m`A ball dropped from 30 m with air resistance. Drag grows with speed, so the net force $mg - F_{\text{drag}}$ shrinks: the acceleration falls and the speed levels off at the **terminal velocity**, where drag equals weight.`,
        {
          sim: "projectile",
          params: { speed: 1, angle: 0, height: 30, g: 9.81, drag: 0.1 },
          graph: "speed",
        },
        m`Set air resistance to 0 and compare the speed graph: a straight line, because the net force stays $mg$.`,
      ),
      example(
        "A lift",
        m`A 60 kg person stands in a lift accelerating upward at 2 m/s² ($g = 9.8$). What does the scale read?`,
        m`Forces: normal $N$ up, weight $mg = 588$ N down.`,
        m`$N - mg = ma$, so $N = 60(9.8 + 2) = 708$ N. The scale reads more than their weight.`,
      ),
      practice(
        num(
          m`A 1500 kg car accelerates at 2 m/s². Net force? (N)`,
          3000,
          m`$F = ma = 1500 \times 2 = 3000$ N.`,
          { unit: "N" },
        ),
        num(
          m`Forces of 10 N east and 4 N west act on a 2 kg box. Its acceleration? (m/s²)`,
          3,
          m`Net 6 N east: $a = 6/2 = 3$ m/s².`,
          { unit: "m/s²" },
        ),
        choose(
          m`The Earth pulls a falling apple down. By Newton's third law, the pair force is…`,
          [
            "the ground pushing the apple up",
            "the apple pulling the Earth up, equally hard",
            "air resistance",
            "the apple's weight",
          ],
          1,
          m`Third-law pairs act on different objects: the apple pulls the Earth with the same size force.`,
        ),
      ),
    ),
    lesson(
      "forces-friction",
      "Friction and inclines",
      "Work with friction, slopes and connected objects.",
      read(
        "Friction",
        m`Friction opposes sliding, along the surface:
- **static**, up to $f_s \le \mu_s N$, holding things still;
- **kinetic**, $f_k = \mu_k N$, once it slides (usually $\mu_k < \mu_s$).

On a slope at angle $\theta$, split the weight: $mg\sin\theta$ **along** the slope and $mg\cos\theta$ **into** it, so $N = mg\cos\theta$. A block stays put if $\tan\theta \le \mu_s$.`,
      ),
      example(
        "Sliding down a slope",
        m`A block slides down a $30^\circ$ slope with $\mu_k = 0.2$ ($g = 9.8$). Its acceleration?`,
        m`Along the slope: $mg\sin30^\circ - \mu_k mg\cos30^\circ = ma$.`,
        m`$a = 9.8(0.5 - 0.2\times0.866) \approx 9.8(0.327) \approx 3.2$ m/s².`,
      ),
      practice(
        num(
          m`A 5 kg box on a flat floor, $\mu_k = 0.3$, $g = 9.8$. Kinetic friction force? (N)`,
          14.7,
          m`$N = 49$ N, $f = 0.3 \times 49 = 14.7$ N.`,
          { unit: "N" },
        ),
        num(
          m`The steepest angle at which a block with $\mu_s = 0.5$ stays still. (degrees, 1 decimal place)`,
          (Math.atan(0.5) * 180) / Math.PI,
          m`$\tan\theta = 0.5$, $\theta \approx 26.6^\circ$.`,
          { tol: 0.06, unit: "°" },
        ),
        num(
          m`A frictionless slope at $30^\circ$ ($g = 9.8$). Acceleration down it? (m/s²)`,
          4.9,
          m`$a = g\sin30^\circ = 4.9$ m/s².`,
          { unit: "m/s²" },
        ),
      ),
    ),
    lesson(
      "energy",
      "Work, energy and power",
      "Use work, kinetic and potential energy, and conservation of energy.",
      read(
        "Energy",
        m`**Work** done by a force is $W = Fd\cos\theta$ (force times distance moved along it), in joules.

- **Kinetic energy** $K = \tfrac12mv^2$.
- **Gravitational potential energy** $U = mgh$.
- **Spring** potential energy $U = \tfrac12kx^2$.

The **work–energy theorem**: net work = change in kinetic energy. Without friction, **mechanical energy** $K + U$ stays the same; friction turns some of it into heat. **Power** is the rate of doing work, $P = \dfrac{W}{t}$, in watts.`,
      ),
      lab(
        "Energy in a swing",
        m`The graph shows the pendulum's **kinetic** energy. Switch to **potential** and then **total**: kinetic and potential swap back and forth while the total stays flat. Add damping and watch the total drain away.`,
        {
          sim: "pendulum",
          params: { length: 2, angle: 40, mass: 1, g: 9.81, damping: 0 },
          graph: "ke",
        },
        m`Energy conservation says the speed at the bottom is $\sqrt{2gh}$, with $h = L(1 - \cos\theta_0)$. Compare with the lab's top speed.`,
      ),
      example(
        "Speed at the bottom",
        m`A skier starts from rest 20 m up a frictionless slope ($g = 9.8$). Speed at the bottom?`,
        m`$mgh = \tfrac12mv^2$ (the mass cancels).`,
        m`$v = \sqrt{2gh} = \sqrt{392} \approx 19.8$ m/s.`,
      ),
      practice(
        num(
          m`Kinetic energy of a 2 kg ball at 3 m/s? (J)`,
          9,
          m`$\tfrac12(2)(9) = 9$ J.`,
          { unit: "J" },
        ),
        num(
          m`A 0.5 kg ball dropped from 5 m ($g = 9.8$). Speed just before landing? (m/s, 2 decimal places)`,
          Math.sqrt(98),
          m`$v = \sqrt{2(9.8)(5)} = \sqrt{98} \approx 9.90$ m/s.`,
          { tol: 0.01, unit: "m/s" },
        ),
        num(
          m`A 60 kg climber goes up 10 m of stairs in 12 s ($g = 9.8$). Power? (W)`,
          490,
          m`$W = mgh = 5880$ J, $P = 5880/12 = 490$ W.`,
          { unit: "W" },
        ),
      ),
    ),
    lesson(
      "momentum",
      "Momentum and collisions",
      "Use conservation of momentum, and tell elastic from inelastic collisions.",
      read(
        "Momentum",
        m`**Momentum** is $\mathbf p = m\mathbf v$. A force over time changes it: the **impulse** $\mathbf J = \mathbf F\Delta t = \Delta\mathbf p$.

With no outside force, the total momentum of a system **never changes**, including through a collision:
$$m_1u_1 + m_2u_2 = m_1v_1 + m_2v_2.$$

Kinetic energy is another matter:
- **elastic** collisions keep it (bouncy, like snooker balls);
- **inelastic** ones lose some to heat and sound;
- **perfectly inelastic**: they stick together and move on at one shared speed.

The **coefficient of restitution** $e = \dfrac{v_2 - v_1}{u_1 - u_2}$ runs from 0 (stick) to 1 (elastic).`,
      ),
      lab(
        "Crash carts",
        m`Two carts on a track. The graph shows the **total momentum**: flat through the crash, whatever the bounciness. Switch to **total kinetic energy**: it only stays flat when $e = 1$.`,
        {
          sim: "collision",
          params: { m1: 2, u1: 3, m2: 1, u2: -1, e: 1 },
          graph: "p",
        },
        m`Set $e = 0$: the carts stick together. Predict their shared speed from momentum: $\dfrac{2(3) + 1(-1)}{3} \approx 1.67$ m/s.`,
      ),
      example(
        "Sticking together",
        m`A 3 kg cart at 4 m/s hits a 1 kg cart at rest and they stick. Speed afterwards, and energy lost?`,
        m`Momentum: $3(4) = 4v$, so $v = 3$ m/s.`,
        m`Kinetic energy: before $\tfrac12(3)(16) = 24$ J, after $\tfrac12(4)(9) = 18$ J. Lost: $6$ J (25%).`,
      ),
      practice(
        num(
          m`Momentum of a 0.15 kg ball at 40 m/s? (kg·m/s)`,
          6,
          m`$0.15 \times 40 = 6$ kg·m/s.`,
        ),
        num(
          m`A 2 kg cart at 5 m/s hits an identical cart at rest, elastically. Speed of the second cart afterwards? (m/s)`,
          5,
          m`Equal masses in an elastic collision swap velocities: the first stops, the second goes at 5 m/s.`,
          { unit: "m/s" },
        ),
        num(
          m`A 0.4 kg ball hits a wall at 10 m/s and bounces back at 8 m/s. Size of the impulse? (N·s)`,
          7.2,
          m`$\Delta p = 0.4(8 - (-10)) = 7.2$ N·s (the direction reverses, so the changes add).`,
        ),
      ),
    ),
    lesson(
      "circular-motion",
      "Circular motion",
      "Explain why moving in a circle needs a force towards the centre, and how big it is.",
      read(
        "Turning needs a force",
        m`Moving in a circle at constant speed is still **accelerating**, because the direction keeps changing. The acceleration points to the **centre**:
$$a_c = \frac{v^2}{r} = \omega^2 r,$$
so there must be a net force towards the centre, $F_c = \dfrac{mv^2}{r}$. It isn't a new kind of force: it's whatever is doing the pulling (tension in a string, friction on tyres, gravity for a satellite).

The **period** $T$ is the time for one lap: $v = \dfrac{2\pi r}{T}$.`,
      ),
      lab(
        "A circular orbit",
        m`At exactly the "circular" speed, the star's gravity provides exactly the centripetal force $\dfrac{mv^2}{r}$, so the planet goes round at a steady distance. The **distance** graph is flat.`,
        {
          sim: "orbit",
          params: { star: 1, distance: 1, speed: 1 },
          graph: "r",
        },
        m`Set the speed to 0.9 or 1.1 times circular: the orbit stretches into an ellipse and the distance graph starts to wave.`,
      ),
      practice(
        num(
          m`A car takes a 50 m radius bend at 10 m/s. Its centripetal acceleration? (m/s²)`,
          2,
          m`$\dfrac{v^2}{r} = \dfrac{100}{50} = 2$ m/s².`,
          { unit: "m/s²" },
        ),
        num(
          m`A 0.2 kg ball on a 0.5 m string swings in a horizontal circle at 3 m/s. Tension (ignore gravity)? (N)`,
          3.6,
          m`$T = \dfrac{mv^2}{r} = \dfrac{0.2 \times 9}{0.5} = 3.6$ N.`,
          { unit: "N" },
        ),
        written(
          m`Why does a car need friction to go round a flat bend?`,
          m`Going round a circle needs a net force towards the centre (centripetal force); on a flat road the only sideways force on the car is friction from the road on the tyres, so friction provides it. Without enough friction the car carries on in a straight line and slides outwards.`,
          m`To turn, the car must accelerate towards the centre of the bend, which needs a net force that way. On a flat road the only sideways force is friction between the tyres and the road, so friction supplies $\dfrac{mv^2}{r}$. On ice there isn't enough, and the car goes straight on.`,
        ),
      ),
    ),
    lesson(
      "gravitation",
      "Gravitation and Kepler's laws",
      "Use Newton's law of gravitation and Kepler's laws for orbits.",
      read(
        "Universal gravitation",
        m`Every two masses attract:
$$F = \frac{Gm_1m_2}{r^2}, \qquad G = 6.67\times10^{-11}\ \text{N·m}^2/\text{kg}^2.$$
Double the distance and the force is a quarter.

For a circular orbit, gravity is the centripetal force: $\dfrac{GMm}{r^2} = \dfrac{mv^2}{r}$, so $v = \sqrt{\dfrac{GM}{r}}$.

**Kepler's laws**:
1. Orbits are ellipses with the star at one focus.
2. A line from star to planet sweeps equal areas in equal times: the planet moves fastest when closest.
3. $T^2 \propto a^3$, where $a$ is the semi-major axis. In years and AU around the Sun: $T^2 = a^3$.

**Escape speed** is $\sqrt2$ times the circular speed: $v_{\text{esc}} = \sqrt{\dfrac{2GM}{r}}$.`,
      ),
      lab(
        "Kepler's laws, live",
        m`An elliptical orbit. The **speed** graph peaks at the closest approach (Kepler's second law). The readout's period follows $T^2 = a^3$ (the third law).`,
        {
          sim: "orbit",
          params: { star: 1, distance: 1, speed: 0.75 },
          graph: "speed",
        },
        m`Push the speed above $1.41\times$ circular: the planet escapes and never comes back.`,
      ),
      practice(
        num(
          m`If the distance between two masses triples, the gravitational force becomes how many times as big? (decimal)`,
          1 / 9,
          m`$\tfrac{1}{3^2} = \tfrac19 \approx 0.111$.`,
          { tol: 0.002 },
        ),
        num(
          m`A planet orbits the Sun with semi-major axis 4 AU. Its period? (years)`,
          8,
          m`$T^2 = a^3 = 64$, $T = 8$ years.`,
          { unit: "years" },
        ),
        num(
          m`Circular orbit speed is 7.7 km/s. What's the escape speed from that height? (km/s, 1 decimal place)`,
          7.7 * Math.SQRT2,
          m`$\sqrt2 \times 7.7 \approx 10.9$ km/s.`,
          { tol: 0.06, unit: "km/s" },
        ),
      ),
    ),
    lesson(
      "shm",
      "Simple harmonic motion",
      "Recognise SHM, and find its period, frequency and energy.",
      read(
        "A restoring force",
        m`Whenever the force pulling something back is proportional to how far it's moved, $F = -kx$, it moves in **simple harmonic motion**:
$$x(t) = A\cos(\omega t + \varphi), \qquad \omega = \sqrt{\frac km}, \qquad T = 2\pi\sqrt{\frac mk}.$$

- The period doesn't depend on the amplitude.
- Speed is greatest at the middle ($v_{\max} = A\omega$); acceleration is greatest at the ends ($a_{\max} = A\omega^2$).
- Energy swaps between kinetic and spring energy; the total is $\tfrac12kA^2$.`,
      ),
      lab(
        "Mass on a spring",
        m`Change the mass and the spring constant and watch the period in the readouts. Heavier means slower; stiffer means faster. Changing how far you pull it out doesn't change the period at all.`,
        {
          sim: "spring",
          params: { mass: 1, k: 20, amplitude: 0.4, damping: 0 },
          graph: "x",
        },
        m`Quadruple the mass: by $T = 2\pi\sqrt{m/k}$ the period should double. Does it?`,
      ),
      practice(
        num(
          m`A 2 kg mass on a spring with $k = 50$ N/m. Period? (s, 3 decimal places)`,
          2 * Math.PI * Math.sqrt(2 / 50),
          m`$T = 2\pi\sqrt{0.04} = 0.4\pi \approx 1.257$ s.`,
          { tol: 0.002, unit: "s" },
        ),
        num(
          m`Same spring, amplitude 0.1 m. Greatest speed? (m/s)`,
          0.5,
          m`$\omega = \sqrt{50/2} = 5$ rad/s, $v_{\max} = A\omega = 0.5$ m/s.`,
          { unit: "m/s" },
        ),
        num(
          m`Total energy for $k = 50$ N/m, $A = 0.1$ m? (J)`,
          0.25,
          m`$\tfrac12(50)(0.01) = 0.25$ J.`,
          { unit: "J" },
        ),
      ),
    ),
    lesson(
      "pendulums",
      "Pendulums",
      "Use the pendulum period formula, and see where it stops being accurate.",
      read(
        "A swinging weight",
        m`For small swings a pendulum is simple harmonic, with
$$T = 2\pi\sqrt{\frac{L}{g}}.$$
The period depends on the length and on gravity, **not** on the mass, and (for small swings) not on how far it swings. That's why pendulum clocks keep time.

For big swings the restoring force is $mg\sin\theta$, not $mg\theta$, and the swing gets slower: at $90^\circ$ it takes about 18% longer than the formula says.`,
      ),
      lab(
        "Time a pendulum",
        m`The readouts show the **measured** period next to the small-swing formula. At a 10° start they agree; at 90° they don't.`,
        {
          sim: "pendulum",
          params: { length: 1, angle: 10, mass: 1, g: 9.81, damping: 0 },
          graph: "angle",
        },
        m`Quadruple the length to 4 m: the period should double. Then try the Moon's gravity (1.62 m/s²).`,
      ),
      practice(
        num(
          m`Period of a 1 m pendulum ($g = 9.81$, small swings)? (s, 2 decimal places)`,
          2 * Math.PI * Math.sqrt(1 / 9.81),
          m`$2\pi\sqrt{1/9.81} \approx 2.01$ s.`,
          { tol: 0.01, unit: "s" },
        ),
        num(
          m`How long must a pendulum be to have a period of 2.00 s ($g = 9.81$)? (m, 3 decimal places)`,
          9.81 / (Math.PI * Math.PI),
          m`$L = g\left(\tfrac{T}{2\pi}\right)^2 = \dfrac{9.81}{\pi^2} \approx 0.994$ m.`,
          { tol: 0.002, unit: "m" },
        ),
        choose(
          m`Doubling a pendulum's mass changes its period by…`,
          ["doubling it", "halving it", "nothing", "a factor of √2"],
          2,
          m`$T = 2\pi\sqrt{L/g}$ has no mass in it.`,
        ),
        expr(
          m`Write the period $T$ in terms of $L$ for a pendulum on the Moon ($g = 1.62$).`,
          "2*pi*sqrt(L/1.62)",
          m`$T = 2\pi\sqrt{L/1.62}$.`,
          { vars: ["L"], domain: [0.2, 5] },
        ),
      ),
    ),
  ],
};
