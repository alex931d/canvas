"use client";

import { Check, Hand, PenLine } from "lucide-react";
import {
  Button,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@/components/kit";
import type { PenMode } from "./pen-input";

const OPTIONS: { mode: PenMode; label: string; hint: string }[] = [
  {
    mode: "auto",
    label: "Automatic",
    hint: "Pen only once you use a pen (Apple Pencil, stylus)",
  },
  {
    mode: "on",
    label: "Pen only",
    hint: "The pen draws, fingers move the board",
  },
  {
    mode: "off",
    label: "Fingers draw too",
    hint: "Like a phone: any touch draws",
  },
];

/**
 * How the pen and fingers work on a tablet: shown on touch screens and once a
 * pen has been used. "Pen only" means fingers move the board, and a resting
 * palm never draws.
 */
export function PenModeButton({
  mode,
  penOnly,
  onChange,
}: {
  mode: PenMode;
  penOnly: boolean;
  onChange: (mode: PenMode) => void;
}) {
  return (
    <div
      className="absolute bottom-[68px] left-3 z-20 lg:bottom-3"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Menu>
        <MenuTrigger asChild>
          <Button
            variant="light"
            size="sm"
            className="gap-1.5 rounded-xl border bg-card shadow-float"
            aria-label={`Pen and touch: ${penOnly ? "pen only" : "fingers draw"}`}
            data-testid="pen-mode"
          >
            {penOnly ? <PenLine /> : <Hand />}
            {penOnly ? "Pen only" : "Touch draws"}
          </Button>
        </MenuTrigger>
        <MenuContent align="start" side="top" className="w-72">
          {OPTIONS.map((o) => (
            <MenuItem
              key={o.mode}
              onSelect={() => onChange(o.mode)}
              data-testid={`pen-mode-${o.mode}`}
            >
              <span className="grid flex-1">
                <span className="font-semibold">{o.label}</span>
                <span className="text-xs text-muted-foreground">{o.hint}</span>
              </span>
              {mode === o.mode ? <Check aria-label="Chosen" /> : null}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
    </div>
  );
}
