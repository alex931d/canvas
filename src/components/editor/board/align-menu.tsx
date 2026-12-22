"use client";

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
} from "lucide-react";
import { Button, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/kit";
import type { Align } from "@/lib/canvas/align";

export type Arrangement = Align | "spread-x" | "spread-y";

const LINE_UP: { id: Align; label: string; Icon: typeof AlignStartVertical }[] = [
  { id: "left", label: "Left edges", Icon: AlignStartVertical },
  { id: "center", label: "Centres, side to side", Icon: AlignCenterVertical },
  { id: "right", label: "Right edges", Icon: AlignEndVertical },
  { id: "top", label: "Top edges", Icon: AlignStartHorizontal },
  { id: "middle", label: "Middles, top to bottom", Icon: AlignCenterHorizontal },
  { id: "bottom", label: "Bottom edges", Icon: AlignEndHorizontal },
];

/** Line up what's selected on one side or the middle, or space it out evenly (three or more). */
export function AlignMenu({ count, onArrange }: { count: number; onArrange: (how: Arrangement) => void }) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button size="sm" variant="ghost" title="Line these up or space them evenly" data-testid="align-menu">
          <AlignStartVertical /> Align
        </Button>
      </MenuTrigger>
      <MenuContent align="center" className="w-60">
        <MenuLabel>Line up</MenuLabel>
        {LINE_UP.map(({ id, label, Icon }) => (
          <MenuItem key={id} onSelect={() => onArrange(id)} data-testid={`align-${id}`}>
            <Icon /> {label}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuLabel>Space evenly</MenuLabel>
        <MenuItem disabled={count < 3} onSelect={() => onArrange("spread-x")} data-testid="align-spread-x">
          <AlignHorizontalSpaceAround /> Side to side
        </MenuItem>
        <MenuItem disabled={count < 3} onSelect={() => onArrange("spread-y")} data-testid="align-spread-y">
          <AlignVerticalSpaceAround /> Top to bottom
        </MenuItem>
        {count < 3 ? <p className="px-2 py-1.5 text-xs text-grey-500">Select three or more to space them evenly.</p> : null}
      </MenuContent>
    </Menu>
  );
}
