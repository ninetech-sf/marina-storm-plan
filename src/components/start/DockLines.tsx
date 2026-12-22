"use client";

import { useState } from "react";
import type { Line } from "@/lib/planDocks";

type Point = { x: number; y: number };
/** Shorter than this is a tap: the next tap ends the dock. */
const TAP = 12;

/** Draws docks over the plan: drag from start to end, or tap both. The ends stay movable, with keys too. */
export function DockLines({ height, lines, onAdd, onChange, label }: {
  height: number; lines: Line[]; onAdd?: (line: Line) => void; onChange: (index: number, line: Line) => void; label: (index: number, end: 1 | 2) => string;
}) {
  const [start, setStart] = useState<Point | null>(null);
  const [now, setNow] = useState<Point | null>(null);
  const [grabbed, setGrabbed] = useState<{ index: number; end: 1 | 2 } | null>(null);

  const inside = (p: Point): Point => ({ x: Math.min(1000, Math.max(0, p.x)), y: Math.min(height, Math.max(0, p.y)) });
  const at = (e: React.PointerEvent<SVGElement>) => {
    const svg = e.currentTarget.ownerSVGElement!;
    return inside(new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse()));
  };
  const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) > TAP;
  const moveEnd = (index: number, end: 1 | 2, p: Point) =>
    onChange(index, { ...lines[index], ...(end === 1 ? { x1: p.x, y1: p.y } : { x2: p.x, y2: p.y }) });
  const finish = (p: Point) => {
    if (!start || !far(start, p)) return;
    onAdd?.({ x1: start.x, y1: start.y, x2: p.x, y2: p.y, sides: "both" });
    setStart(null);
  };

  return (
    <g>
      <rect width="1000" height={height} fill="transparent" className={onAdd ? "cursor-crosshair touch-none" : ""}
        onPointerDown={(e) => {
          if (!onAdd) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = at(e);
          setNow(p);
          if (start) finish(p); else setStart(p);
        }}
        onPointerMove={(e) => { if (start) setNow(at(e)); }}
        onPointerUp={(e) => finish(at(e))} />
      {start && now && (
        <g pointerEvents="none" className="stroke-primary">
          <path d={`M${start.x} ${start.y}L${now.x} ${now.y}`} strokeWidth="6" strokeLinecap="round" />
          <circle cx={start.x} cy={start.y} r="9" className="fill-paper" strokeWidth="4" />
        </g>
      )}
      {lines.map((line, index) => (
        <g key={index}>
          <path d={`M${line.x1} ${line.y1}L${line.x2} ${line.y2}`} className="stroke-side" strokeWidth="6" strokeLinecap="round" pointerEvents="none" />
          {([1, 2] as const).map((end) => {
            const p = end === 1 ? { x: line.x1, y: line.y1 } : { x: line.x2, y: line.y2 };
            return (
              <g key={end} role="button" tabIndex={0} aria-label={label(index, end)} className="cursor-grab touch-none"
                transform={`translate(${p.x} ${p.y})`}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setStart(null); setGrabbed({ index, end }); }}
                onPointerMove={(e) => { if (grabbed?.index === index && grabbed.end === end) moveEnd(index, end, at(e)); }}
                onPointerUp={() => setGrabbed(null)} onPointerCancel={() => setGrabbed(null)}
                onKeyDown={(e) => {
                  const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
                  if (!step) return;
                  e.preventDefault();
                  moveEnd(index, end, inside({ x: p.x + step[0], y: p.y + step[1] }));
                }}>
                <circle r="24" fill="transparent" />
                <circle r="9" className="fill-paper stroke-side" strokeWidth="4" />
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}
