"use client";

import { SidePanel, Tab, TabList, Tabs } from "@/components/kit";
import type { CanvasElement, TheoremElement } from "@/lib/canvas/schema";
import { useAiAllowance } from "../ai-allowance";
import { CircuitTool } from "./circuit-tool";
import { ForceTool } from "./force-tool";
import { GroupTool } from "./group-tool";
import { MatrixTool } from "./matrix-tool";
import { PermTool } from "./perm-tool";
import { ProofTool } from "./proof-tool";
import { TheoremTool } from "./theorem-tool";
import type { Place } from "./shared";
import { TriangleTool } from "./triangle-tool";
import { TrigTool } from "./trig-tool";
import { WorksheetTool } from "./worksheet-tool";

export type MathTab = "triangle" | "trig" | "matrix" | "group" | "perm" | "circuit" | "force" | "theorem" | "proof" | "worksheet";

/**
 * Math tools beside the canvas (members only): a triangle solver, exact
 * trig values on the unit circle, matrices (row reduction with every step,
 * determinants, inverses, eigenvalues), a group explorer (Cayley tables and
 * graphs, subgroups, cosets, the lattice), permutations, DC circuits,
 * free-body diagrams, numbered
 * definition / theorem / proof cards, a two-column proof
 * builder the AI can check, and worksheets. Results go on the canvas as figures made of
 * ordinary elements. Non-modal, like the chemistry panel.
 */
export function MathPanel({
  open,
  onOpenChange,
  tab,
  onTabChange,
  place,
  canInsert,
  elements,
  getSelection,
  title,
  editTheoremId = null,
  onEditTheorem,
  onUpdate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: MathTab;
  onTabChange: (tab: MathTab) => void;
  place: Place;
  canInsert: boolean;
  elements: readonly CanvasElement[];
  getSelection: () => string[];
  title: string;
  /** A theorem card to change in the Theorems tab. */
  editTheoremId?: string | null;
  onEditTheorem?: (id: string | null) => void;
  onUpdate?: (el: CanvasElement) => void;
}) {
  const editing = (editTheoremId ? elements.find((e): e is TheoremElement => e.id === editTheoremId && e.type === "theorem") : null) ?? null;
  const ai = useAiAllowance(open);
  return (
    <SidePanel
      open={open}
      onOpenChange={onOpenChange}
      modal={false}
      title="Math tools"
      description="Solve triangles, find exact trig values, work with matrices, groups and permutations, solve circuits and forces, write theorems and proofs and make worksheets. Everything can go on the canvas."
      className="overflow-y-auto sm:max-w-[680px]"
      onInteractOutside={(e) => e.preventDefault()}
      data-scrollable
      data-testid="math-panel"
    >
      <Tabs value={tab} onValueChange={(v) => onTabChange(v as MathTab)} className="gap-4 px-5 pb-6">
        <TabList className="w-full overflow-x-auto">
          <Tab value="triangle">Triangles</Tab>
          <Tab value="trig">Trig</Tab>
          <Tab value="matrix">Matrices</Tab>
          <Tab value="group">Groups</Tab>
          <Tab value="perm">Permutations</Tab>
          <Tab value="circuit">Circuits</Tab>
          <Tab value="force">Forces</Tab>
          <Tab value="theorem">Theorems</Tab>
          <Tab value="proof">Proofs</Tab>
          <Tab value="worksheet">Worksheet</Tab>
        </TabList>
        <Kept value="triangle" tab={tab}>
          <TriangleTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="trig" tab={tab}>
          <TrigTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="matrix" tab={tab}>
          <MatrixTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="group" tab={tab}>
          <GroupTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="perm" tab={tab}>
          <PermTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="circuit" tab={tab}>
          <CircuitTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="force" tab={tab}>
          <ForceTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="theorem" tab={tab}>
          <TheoremTool
            key={editing?.id ?? "new"}
            place={place}
            canInsert={canInsert}
            elements={elements}
            editing={editing}
            onUpdate={(el) => {
              onUpdate?.(el);
              onEditTheorem?.(null);
            }}
            onStopEditing={() => onEditTheorem?.(null)}
          />
        </Kept>
        <Kept value="proof" tab={tab}>
          <ProofTool place={place} canInsert={canInsert} />
        </Kept>
        <Kept value="worksheet" tab={tab}>
          <WorksheetTool place={place} canInsert={canInsert} elements={elements} getSelection={getSelection} title={title} />
        </Kept>
        {ai ? (
          <p className="text-xs text-muted-foreground" data-testid="ai-left">
            {ai.left} of {ai.limit} AI checks and worksheets left this month. Everything else, and printing, doesn’t use any.
          </p>
        ) : null}
      </Tabs>
    </SidePanel>
  );
}

/** A tab's content that stays mounted while hidden, so a half-written proof survives a look at another tab. */
function Kept({ value, tab, children }: { value: MathTab; tab: MathTab; children: React.ReactNode }) {
  return (
    <div role="tabpanel" hidden={value !== tab} aria-label={value} className="outline-none">
      {children}
    </div>
  );
}
