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

export const CIRCUITS: Course = {
  id: "circuits",
  title: "Circuits",
  subject: "Engineering",
  blurb:
    "DC analysis from Ohm's law to Thévenin, then op-amps, capacitors, inductors, transients and AC.",
  level:
    "For a first circuits course. You'll need algebra; the last few lessons use a little calculus and complex numbers.",
  icon: "⚡",
  cover: "neon",
  track: "circuits",
  lessons: [
    lesson(
      "basics",
      "Charge, current, voltage and power",
      "Use the units of circuits and the passive sign convention.",
      read(
        "The four quantities",
        m`- **Charge** $q$, in coulombs (C).
- **Current** $i = \dfrac{dq}{dt}$, charge flowing per second, in amperes (A).
- **Voltage** $v$, the energy per coulomb between two points, in volts (V).
- **Power** $p = vi$, in watts (W). Energy is power times time; 1 kWh $= 3.6\times10^6$ J.

**Passive sign convention**: if the current enters an element at its $+$ terminal, $p = vi$ is the power the element **absorbs**. A negative answer means it is really **delivering** power (like a battery being discharged). In any circuit, the total power absorbed is zero: what the sources deliver, the rest absorb.`,
      ),
      practice(
        num(
          m`3 C of charge passes a point in 2 s. The current? (A)`,
          1.5,
          m`$i = \dfrac{3}{2} = 1.5$ A.`,
          { unit: "A" },
        ),
        num(m`A 12 V lamp draws 2 A. Its power? (W)`, 24, m`$p = vi = 24$ W.`, {
          unit: "W",
        }),
        num(
          m`A current of 2 A enters an element's $-$ terminal, and the voltage across it ($+$ to $-$) is 5 V. Power absorbed? (W)`,
          -10,
          m`Entering at $-$ means using $-2$ A in $p = vi$: $p = 5(-2) = -10$ W. It delivers 10 W.`,
          { unit: "W" },
        ),
        num(
          m`A 60 W bulb runs for 5 hours. Energy used? (kWh)`,
          0.3,
          m`$60 \times 5 = 300$ Wh $= 0.3$ kWh.`,
          { unit: "kWh" },
        ),
      ),
    ),
    lesson(
      "ohm-kirchhoff",
      "Ohm's law and Kirchhoff's laws",
      "Solve simple circuits with Ohm's law, KCL and KVL.",
      read(
        "Three laws",
        m`**Ohm's law**: for a resistor, $v = iR$ (resistance in ohms, Ω). Its power is $p = i^2R = \dfrac{v^2}{R}$, always absorbed.

**Kirchhoff's current law (KCL)**: the currents into any node add to zero; what flows in flows out.

**Kirchhoff's voltage law (KVL)**: the voltages around any closed loop add to zero; the rises equal the drops.`,
      ),
      example(
        "A single loop",
        m`A 12 V source drives a 2 Ω and a 4 Ω resistor in a single loop. Find the current and the voltage across the 4 Ω.`,
        m`KVL: $12 = 2i + 4i$, so $i = 2$ A.`,
        m`$v_{4\Omega} = 2 \times 4 = 8$ V (and 4 V across the 2 Ω: $8 + 4 = 12$ ✓).`,
      ),
      practice(
        num(
          m`The current through a 220 Ω resistor with 11 V across it? (A)`,
          0.05,
          m`$i = \dfrac{11}{220} = 0.05$ A.`,
          { unit: "A" },
        ),
        num(
          m`At a node, 3 A and 2 A flow in, and 4 A flows out through one wire. How much flows out through the only other wire? (A)`,
          1,
          m`KCL: $3 + 2 = 4 + i$, so $i = 1$ A.`,
          { unit: "A" },
        ),
        num(
          m`In a loop, a 10 V source drives two resistors. One has 3 V across it. The other? (V)`,
          7,
          m`KVL: $10 = 3 + v$, so $v = 7$ V.`,
          { unit: "V" },
        ),
      ),
    ),
    lesson(
      "series-parallel",
      "Series and parallel resistors",
      "Combine resistors, and use voltage and current dividers.",
      read(
        "Combining",
        m`**Series** (same current): $R_{\text{eq}} = R_1 + R_2 + \dots$

**Parallel** (same voltage): $\dfrac{1}{R_{\text{eq}}} = \dfrac{1}{R_1} + \dfrac{1}{R_2} + \dots$; for two, $R_1 \parallel R_2 = \dfrac{R_1R_2}{R_1 + R_2}$. A parallel combination is always smaller than its smallest resistor.

**Voltage divider** (series): $v_2 = v\,\dfrac{R_2}{R_1 + R_2}$.

**Current divider** (parallel): $i_1 = i\,\dfrac{R_2}{R_1 + R_2}$. The current takes the easier path, so more goes through the **smaller** resistor.`,
      ),
      example(
        "Simplify, then divide",
        m`A 4 Ω resistor in series with (6 Ω ∥ 12 Ω), across 16 V. Find the current from the source and the voltage across the parallel pair.`,
        m`$6 \parallel 12 = \dfrac{72}{18} = 4$ Ω, so $R_{\text{eq}} = 8$ Ω and $i = 2$ A.`,
        m`Divider: the parallel pair gets $16 \times \tfrac48 = 8$ V.`,
      ),
      practice(
        num(m`6 Ω in parallel with 3 Ω? (Ω)`, 2, m`$\dfrac{18}{9} = 2$ Ω.`, {
          unit: "Ω",
        }),
        num(
          m`9 V across a 1 kΩ and a 2 kΩ in series. The voltage across the 2 kΩ? (V)`,
          6,
          m`$9 \times \tfrac{2}{3} = 6$ V.`,
          { unit: "V" },
        ),
        num(
          m`6 A splits between 2 Ω and 4 Ω in parallel. The current through the 2 Ω? (A)`,
          4,
          m`$6 \times \dfrac{4}{2 + 4} = 4$ A.`,
          { unit: "A" },
        ),
      ),
    ),
    lesson(
      "nodal",
      "Nodal analysis",
      "Find node voltages by writing KCL at each node.",
      read(
        "One equation per node",
        m`1. Pick a **reference node** (ground, 0 V), usually the one with most connections.
2. Name the voltage at every other node, $v_1, v_2, \dots$
3. At each unknown node, write **KCL**: the currents leaving add to zero. The current leaving node $a$ through $R$ to node $b$ is $\dfrac{v_a - v_b}{R}$.
4. Solve the equations.

A voltage source between two non-reference nodes makes a **supernode**: write one KCL for the two nodes together, plus the source's equation $v_a - v_b = V_s$.`,
      ),
      example(
        "One unknown node",
        m`Node $v$ connects to a 12 V source through 4 Ω, and to ground through 12 Ω and through 6 Ω. Find $v$.`,
        m`KCL (currents leaving): $\dfrac{v - 12}{4} + \dfrac{v}{12} + \dfrac{v}{6} = 0$.`,
        m`Times 12: $3v - 36 + v + 2v = 0$, so $v = 6$ V.`,
      ),
      practice(
        num(
          m`Node $v$ connects to a 10 V source through 2 Ω, to ground through 3 Ω, and a 1 A current source pushes current into it. Find $v$. (V)`,
          7.2,
          m`$\dfrac{v - 10}{2} + \dfrac{v}{3} - 1 = 0$. Times 6: $3v - 30 + 2v - 6 = 0$, $v = 7.2$ V.`,
          { unit: "V" },
        ),
        num(
          m`With that $v$, the current through the 3 Ω? (A)`,
          2.4,
          m`$\dfrac{7.2}{3} = 2.4$ A.`,
          { unit: "A" },
        ),
        choose(
          m`A voltage source sits between nodes 1 and 2, neither of them ground. You…`,
          [
            "write KCL at node 1 and node 2 separately",
            "treat nodes 1 and 2 as one supernode, plus v₁ − v₂ = Vₛ",
            "replace the source with a short circuit",
            "can't use nodal analysis",
          ],
          1,
          m`The current through a voltage source is unknown, so KCL around both nodes together avoids it.`,
        ),
      ),
    ),
    lesson(
      "mesh",
      "Mesh analysis",
      "Find mesh currents by writing KVL round each loop.",
      read(
        "One equation per loop",
        m`For a planar circuit:
1. Give each **mesh** (a loop with nothing inside it) a clockwise current $i_1, i_2, \dots$
2. Write **KVL** round each mesh. A resistor shared by meshes 1 and 2 carries $i_1 - i_2$ (as seen from mesh 1).
3. Solve.

A current source on the edge of one mesh fixes that mesh's current. One shared by two meshes makes a **supermesh**: KVL round the outside of both, plus the source's equation.`,
      ),
      example(
        "Two meshes",
        m`Mesh 1: a 10 V source and a 2 Ω resistor. Mesh 2: a 4 Ω resistor. The meshes share another 4 Ω resistor. Find the mesh currents.`,
        m`Mesh 1: $10 = 2i_1 + 4(i_1 - i_2)$. Mesh 2: $0 = 4(i_2 - i_1) + 4i_2$, so $i_1 = 2i_2$.`,
        m`Then $10 = 4i_2 + 4i_2$, so $i_2 = 1.25$ A and $i_1 = 2.5$ A. The shared resistor carries $1.25$ A.`,
      ),
      practice(
        num(
          m`Mesh 1: a 20 V source and 5 Ω. Mesh 2: 10 Ω. They share a 10 Ω resistor. Find $i_1$. (A)`,
          2,
          m`$20 = 15i_1 - 10i_2$ and $0 = -10i_1 + 20i_2$, so $i_1 = 2i_2$; $20 = 20i_2$, $i_2 = 1$, $i_1 = 2$ A.`,
          { unit: "A" },
        ),
        num(
          m`A single loop: a 12 V source and a 4 V source opposing it, with 4 Ω of resistance in total. The current? (A)`,
          2,
          m`KVL: $12 - 4 = 4i$, $i = 2$ A.`,
          { unit: "A" },
        ),
        choose(
          m`Mesh analysis needs one equation per…`,
          ["node", "mesh", "resistor", "source"],
          1,
          m`One KVL per mesh (nodal analysis needs one KCL per non-reference node).`,
        ),
      ),
    ),
    lesson(
      "superposition",
      "Superposition and source transformation",
      "Split a circuit with several sources into simpler ones, and swap source types.",
      read(
        "Linearity",
        m`A circuit of resistors and independent sources is **linear**, so any voltage or current is the **sum** of what each source would cause on its own. To turn a source **off**:
- a voltage source becomes a **short circuit** (0 V);
- a current source becomes an **open circuit** (0 A).

Superposition works for voltages and currents, but **not power**, which is quadratic.

**Source transformation**: a voltage source $V_s$ in series with $R$ behaves exactly like a current source $\dfrac{V_s}{R}$ in parallel with the same $R$, and back.`,
      ),
      example(
        "Two sources",
        m`A 12 V source feeds node $v$ through 2 Ω; the node goes to ground through 2 Ω; a 2 A current source pushes into the node. Find $v$.`,
        m`12 V alone (current source open): a divider, $v' = 6$ V.`,
        m`2 A alone (voltage source shorted): 2 A into $2 \parallel 2 = 1$ Ω, so $v'' = 2$ V. Together $v = 8$ V.`,
      ),
      practice(
        num(
          m`A 10 V source in series with 5 Ω, as a current source in parallel with 5 Ω. The current? (A)`,
          2,
          m`$\dfrac{10}{5} = 2$ A.`,
          { unit: "A" },
        ),
        num(
          m`A 3 A source in parallel with 4 Ω, as a voltage source in series with 4 Ω. The voltage? (V)`,
          12,
          m`$3 \times 4 = 12$ V.`,
          { unit: "V" },
        ),
        choose(
          m`When using superposition, a voltage source you turn off becomes…`,
          [
            "an open circuit",
            "a short circuit",
            "a 1 Ω resistor",
            "a current source",
          ],
          1,
          m`Zero volts across it: a wire.`,
        ),
        written(
          m`Why can't you find a resistor's power by adding the powers from each source separately?`,
          m`Power is i squared R, which isn't linear: (i1 + i2)^2 R is not i1^2 R + i2^2 R because of the cross term 2 i1 i2 R. Add the currents (or voltages) first, then find the power.`,
          m`$p = i^2R$ and $(i_1 + i_2)^2R \ne i_1^2R + i_2^2R$: the cross term $2i_1i_2R$ is missing. Add the currents first, then square.`,
        ),
      ),
    ),
    lesson(
      "thevenin",
      "Thévenin and Norton equivalents",
      "Replace a circuit by one source and one resistor, and find maximum power transfer.",
      read(
        "Any circuit, seen from two terminals",
        m`Seen from two terminals $a$–$b$, any linear circuit acts like:
- **Thévenin**: a voltage source $V_{\text{Th}}$ in series with $R_{\text{Th}}$;
- **Norton**: a current source $I_N$ in parallel with $R_N = R_{\text{Th}}$.

To find them:
1. $V_{\text{Th}}$ is the **open-circuit** voltage across $a$–$b$.
2. $I_N$ is the **short-circuit** current from $a$ to $b$, and $I_N = \dfrac{V_{\text{Th}}}{R_{\text{Th}}}$.
3. $R_{\text{Th}}$: turn off the independent sources and find the resistance seen from $a$–$b$.

**Maximum power transfer**: a load gets the most power when $R_L = R_{\text{Th}}$, and that power is $\dfrac{V_{\text{Th}}^2}{4R_{\text{Th}}}$.`,
      ),
      example(
        "A divider",
        m`A 12 V source in series with 4 Ω, then 12 Ω from there to ground; the terminals are across the 12 Ω.`,
        m`Open circuit: $V_{\text{Th}} = 12 \times \tfrac{12}{16} = 9$ V. Source shorted: $R_{\text{Th}} = 4 \parallel 12 = 3$ Ω.`,
        m`Norton: $I_N = \tfrac93 = 3$ A. Best load: 3 Ω, getting $\dfrac{81}{12} = 6.75$ W.`,
      ),
      practice(
        num(
          m`A 20 V source in series with 10 Ω, then 10 Ω to ground; the terminals are across the second 10 Ω. $V_{\text{Th}}$? (V)`,
          10,
          m`Divider: $20 \times \tfrac12 = 10$ V.`,
          { unit: "V" },
        ),
        num(
          m`Same circuit: $R_{\text{Th}}$? (Ω)`,
          5,
          m`$10 \parallel 10 = 5$ Ω.`,
          { unit: "Ω" },
        ),
        num(
          m`Same circuit: the most power any load can draw? (W)`,
          5,
          m`$\dfrac{10^2}{4 \times 5} = 5$ W, with a 5 Ω load.`,
          { unit: "W" },
        ),
        num(m`And its Norton current? (A)`, 2, m`$\dfrac{10}{5} = 2$ A.`, {
          unit: "A",
        }),
      ),
    ),
    lesson(
      "op-amps",
      "Operational amplifiers",
      "Analyse ideal op-amp circuits: inverting, non-inverting, summers and followers.",
      read(
        "Two golden rules",
        m`With negative feedback (output connected back to the $-$ input), an **ideal op-amp** obeys:
1. **No current** flows into either input.
2. The inputs sit at the **same voltage**: $v_+ = v_-$.

Then nodal analysis at the $-$ input gives:
- **inverting amplifier**: $v_o = -\dfrac{R_f}{R_{\text{in}}}v_{\text{in}}$;
- **non-inverting amplifier**: $v_o = \left(1 + \dfrac{R_f}{R_1}\right)v_{\text{in}}$;
- **summing amplifier**: $v_o = -R_f\left(\dfrac{v_1}{R_1} + \dfrac{v_2}{R_2} + \dots\right)$;
- **voltage follower** (output wired straight to $-$): $v_o = v_{\text{in}}$, a buffer that draws no current.

A real op-amp's output can't go beyond its supply voltages; it **saturates**.`,
      ),
      example(
        "Inverting amplifier",
        m`$R_{\text{in}} = 2$ kΩ, $R_f = 10$ kΩ, $v_{\text{in}} = 0.5$ V. Find $v_o$.`,
        m`$v_- = v_+ = 0$, so the current through $R_{\text{in}}$ is $\dfrac{0.5}{2000} = 0.25$ mA, and all of it goes on through $R_f$.`,
        m`$v_o = 0 - 0.25\text{ mA} \times 10\text{ kΩ} = -2.5$ V, matching $-\tfrac{10}{2}(0.5)$.`,
      ),
      practice(
        num(
          m`Inverting amplifier, $R_{\text{in}} = 1$ kΩ, $R_f = 10$ kΩ, $v_{\text{in}} = 0.2$ V. $v_o$? (V)`,
          -2,
          m`$-10 \times 0.2 = -2$ V.`,
          { unit: "V" },
        ),
        num(
          m`Non-inverting amplifier with $R_1 = 1$ kΩ, $R_f = 4$ kΩ. Its gain?`,
          5,
          m`$1 + 4 = 5$.`,
        ),
        num(
          m`A summer with $R_f = 10$ kΩ: 1 V in through 10 kΩ and 0.5 V in through 5 kΩ. $v_o$? (V)`,
          -2,
          m`$-10\text{k}\left(\tfrac{1}{10\text{k}} + \tfrac{0.5}{5\text{k}}\right) = -(1 + 1) = -2$ V.`,
          { unit: "V" },
        ),
      ),
    ),
    lesson(
      "c-and-l",
      "Capacitors and inductors",
      "Use the equations of capacitors and inductors, the energy they store, and how they combine.",
      read(
        "Storing energy",
        m`**Capacitor** (capacitance $C$, in farads; usually µF or nF):
- $i = C\dfrac{dv}{dt}$, storing energy $\tfrac12Cv^2$;
- its **voltage** can't change suddenly;
- in DC steady state it's an **open circuit**;
- in series they combine like resistors in parallel; in parallel they add.

**Inductor** (inductance $L$, in henries; usually mH):
- $v = L\dfrac{di}{dt}$, storing energy $\tfrac12Li^2$;
- its **current** can't change suddenly;
- in DC steady state it's a **short circuit**;
- in series they add; in parallel they combine like resistors in parallel.`,
      ),
      practice(
        num(
          m`Energy in a 100 µF capacitor charged to 10 V? (J)`,
          0.005,
          m`$\tfrac12(100\times10^{-6})(100) = 0.005$ J.`,
          { unit: "J", tol: 0.0001 },
        ),
        num(
          m`6 µF and 3 µF in series? (µF)`,
          2,
          m`Like parallel resistors: $\dfrac{18}{9} = 2$ µF.`,
          { unit: "µF" },
        ),
        num(
          m`The current in a 10 mH inductor rises at 200 A/s. The voltage across it? (V)`,
          2,
          m`$v = 0.01 \times 200 = 2$ V.`,
          { unit: "V" },
        ),
        choose(
          m`In a DC circuit that has settled, a capacitor acts like…`,
          [
            "a short circuit",
            "an open circuit",
            "a resistor",
            "a voltage source of 0 V",
          ],
          1,
          m`$v$ is constant, so $i = C\dfrac{dv}{dt} = 0$: no current flows.`,
        ),
      ),
    ),
    lesson(
      "first-order",
      "First-order circuits",
      "Find the response of RC and RL circuits using the time constant.",
      read(
        "One energy store",
        m`A circuit with one capacitor or one inductor (plus resistors and DC sources) settles **exponentially**, with **time constant**
$$\tau = RC \quad\text{or}\quad \tau = \frac{L}{R},$$
where $R$ is the Thévenin resistance the capacitor or inductor sees.

Every such response has the same shape:
$$x(t) = x(\infty) + \big[x(0) - x(\infty)\big]e^{-t/\tau}.$$
Find the starting value (capacitor voltage or inductor current can't jump), the final value (capacitor open, inductor short), and $\tau$.

After $1\tau$ it has gone 63% of the way; after $5\tau$, over 99%: in practice, finished.`,
      ),
      graph(
        "Charging a capacitor",
        m`$v(t) = 5\left(1 - e^{-t/\tau}\right)$: a capacitor charging to 5 V. The slider sets $\tau$ (as $k$), in seconds.`,
        {
          fns: [{ expr: "5*(1 - exp(-x/k))" }, { expr: "5", color: "#b9b5ab" }],
          params: [{ name: "k", value: 1, min: 0.2, max: 3 }],
          x: [0, 8],
          y: [-0.5, 6],
        },
        m`At $t = \tau$ the curve is at $5 \times 0.632 \approx 3.16$ V, whatever $\tau$ is. Check it with two different slider values.`,
      ),
      practice(
        num(
          m`$\tau$ for 10 kΩ and 100 µF? (s)`,
          1,
          m`$10^4 \times 10^{-4} = 1$ s.`,
          { unit: "s" },
        ),
        num(
          m`A capacitor charges from 0 V towards 10 V with $\tau = 1$ s. Its voltage at $t = 2$ s? (V, 2 decimal places)`,
          10 * (1 - Math.exp(-2)),
          m`$10(1 - e^{-2}) \approx 8.65$ V.`,
          { unit: "V", tol: 0.01 },
        ),
        num(
          m`$\tau$ for an RL circuit with $L = 0.5$ H, $R = 100$ Ω? (s)`,
          0.005,
          m`$\dfrac{0.5}{100} = 0.005$ s (5 ms).`,
          { unit: "s", tol: 0.0001 },
        ),
      ),
    ),
    lesson(
      "second-order",
      "Second-order circuits",
      "Tell overdamped, critically damped and underdamped RLC responses apart.",
      read(
        "Two energy stores",
        m`An RLC circuit has two energy stores, so its natural response solves a second-order equation, $s^2 + 2\alpha s + \omega_0^2 = 0$, with
$$\omega_0 = \frac{1}{\sqrt{LC}} \quad\text{and}\quad \alpha = \frac{R}{2L}\ \text{(series)} \ \text{ or } \ \alpha = \frac{1}{2RC}\ \text{(parallel)}.$$

- $\alpha > \omega_0$: **overdamped**, two decaying exponentials, no oscillation.
- $\alpha = \omega_0$: **critically damped**, the fastest settling without overshoot.
- $\alpha < \omega_0$: **underdamped**, it rings at $\omega_d = \sqrt{\omega_0^2 - \alpha^2}$ inside an envelope $e^{-\alpha t}$.`,
      ),
      graph(
        "Ringing",
        m`An underdamped response $e^{-at}\cos(nt)$, with damping $a$ ($\alpha$) and ringing frequency $n$ ($\omega_d$). The grey curves are the envelope $\pm e^{-at}$.`,
        {
          fns: [
            { expr: "exp(-a*x)*cos(n*x)" },
            { expr: "exp(-a*x)", color: "#b9b5ab" },
            { expr: "-exp(-a*x)", color: "#b9b5ab" },
          ],
          params: [
            { name: "a", value: 0.4, min: 0, max: 3 },
            { name: "n", value: 4, min: 0.5, max: 8 },
          ],
          x: [0, 8],
          y: [-1.2, 1.2],
        },
        m`Turn $a$ up and the ringing dies faster; at $a = 0$ (no resistance) it rings for ever.`,
      ),
      practice(
        num(
          m`Series RLC with $L = 1$ H, $C = 0.25$ F. $\omega_0$? (rad/s)`,
          2,
          m`$\dfrac{1}{\sqrt{0.25}} = 2$ rad/s.`,
          { unit: "rad/s" },
        ),
        num(
          m`Same $L$ and $C$: the $R$ for critical damping? (Ω)`,
          4,
          m`$\alpha = \omega_0$: $\dfrac{R}{2} = 2$, $R = 4$ Ω.`,
          { unit: "Ω" },
        ),
        choose(
          m`Same circuit with $R = 2$ Ω is…`,
          ["overdamped", "critically damped", "underdamped"],
          2,
          m`$\alpha = 1 < \omega_0 = 2$.`,
        ),
        num(
          m`Its ringing frequency $\omega_d$? (rad/s, 3 decimal places)`,
          Math.sqrt(3),
          m`$\sqrt{4 - 1} = \sqrt3 \approx 1.732$ rad/s.`,
          { unit: "rad/s", tol: 0.002 },
        ),
      ),
    ),
    lesson(
      "ac",
      "AC circuits and phasors",
      "Use phasors and impedance to analyse AC circuits, and find AC power.",
      read(
        "Sinusoids as complex numbers",
        m`In AC steady state every voltage and current is a sinusoid at the same $\omega$; only the size and phase differ. A **phasor** stores those two: $v(t) = V_m\cos(\omega t + \phi)$ becomes $\mathbf V = V_m\angle\phi$.

Each element then obeys Ohm's law, $\mathbf V = \mathbf Z\mathbf I$, with **impedance**:
$$Z_R = R, \qquad Z_L = j\omega L, \qquad Z_C = \frac{1}{j\omega C}.$$
Impedances combine like resistances, and every DC method (KCL, KVL, nodal, mesh, Thévenin) works, in complex numbers.

- In an inductor, the current lags the voltage by $90^\circ$; in a capacitor, it leads by $90^\circ$.
- **Average power** is $P = V_{\text{rms}}I_{\text{rms}}\cos\theta$, where $\theta$ is the angle between voltage and current. $\cos\theta$ is the **power factor**, and $V_{\text{rms}} = V_m/\sqrt2$.`,
      ),
      graph(
        "Phase",
        m`Voltage $\sin x$ and a current $\sin(x - h)$. The slider $h$ is the phase lag. At $h = \pi/2 \approx 1.57$ the current peaks a quarter-cycle late: a pure inductor.`,
        {
          fns: [{ expr: "sin(x)" }, { expr: "0.7*sin(x - h)" }],
          params: [{ name: "h", value: 1.57, min: -1.57, max: 1.57 }],
          x: [0, 12.57],
          y: [-1.3, 1.3],
        },
        m`Set $h$ to $-1.57$: now the current leads, like a capacitor's.`,
      ),
      example(
        "Series RL",
        m`$R = 3$ Ω in series with $L = 4$ mH at $\omega = 1000$ rad/s, driven by $10\angle0^\circ$ V. Find the current.`,
        m`$Z_L = j(1000)(0.004) = j4$ Ω, so $\mathbf Z = 3 + j4 = 5\angle53.1^\circ$ Ω.`,
        m`$\mathbf I = \dfrac{10\angle0^\circ}{5\angle53.1^\circ} = 2\angle{-53.1^\circ}$ A: it lags the voltage, as it should with an inductor.`,
      ),
      practice(
        num(m`$|Z|$ for $3 + j4$ Ω? (Ω)`, 5, m`$\sqrt{9 + 16} = 5$ Ω.`, {
          unit: "Ω",
        }),
        num(
          m`$|Z_C|$ of 100 µF at $\omega = 1000$ rad/s? (Ω)`,
          10,
          m`$\dfrac{1}{1000 \times 10^{-4}} = 10$ Ω.`,
          { unit: "Ω" },
        ),
        num(
          m`$V_{\text{rms}} = 10$ V, $I_{\text{rms}} = 2$ A, and the current lags by $60^\circ$. Average power? (W)`,
          10,
          m`$10 \times 2 \times \cos60^\circ = 10$ W.`,
          { unit: "W" },
        ),
        choose(
          m`In a capacitor, the current…`,
          [
            "is in phase with the voltage",
            "lags the voltage by 90°",
            "leads the voltage by 90°",
            "is always zero",
          ],
          2,
          m`$Z_C = \dfrac{1}{j\omega C} = \dfrac{1}{\omega C}\angle{-90^\circ}$, so $\mathbf I = \mathbf V/Z_C$ is $90^\circ$ ahead.`,
        ),
      ),
    ),
  ],
};
