"use client";

import { useState } from "react";
import { LabPanel } from "@/components/lab/lab-editor";
import { newLab } from "@/lib/lab/defaults";
import { paramsFor, SIMS } from "@/lib/lab/physics";
import type { LabSpec } from "@/lib/learn/types";

/** A lesson's physics lab: the experiment the lesson set up, free to change. */
export function LearnLab({ spec }: { spec: LabSpec }) {
  const [lab, setLab] = useState(() => ({
    ...newLab(spec.sim),
    params: paramsFor(spec.sim, spec.params),
    graph: spec.graph ?? SIMS[spec.sim].graph,
  }));
  return (
    <div data-testid="learn-lab">
      <LabPanel lab={lab} setLab={setLab} fixedSim compact />
    </div>
  );
}
