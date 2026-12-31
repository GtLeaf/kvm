import { useCallback, useEffect, useRef, useState } from "react";

import { BUTTON_LEFT } from "@/utils/touchGesture";

interface Point {
  x: number;
  y: number;
}
type State = "off" | "armed" | "holding";
const clamp = (value: number) => Math.min(32767, Math.max(0, value));

// The first contact selects an absolute anchor. Subsequent strokes move by
// their deltas in HID units, so lifting and re-centering never moves the mouse.
export function useDragLock(
  enabled: boolean,
  map: (x: number, y: number, insideOnly?: boolean) => Point | null,
  send: (x: number, y: number, buttons: number) => void,
) {
  const [state, setState] = useState<State>("off");
  const cursor = useRef<Point | null>(null);
  const finger = useRef<Point | null>(null);
  const release = useCallback(() => {
    const point = cursor.current;
    cursor.current = null;
    finger.current = null;
    setState("off");
    if (point) send(point.x, point.y, 0);
  }, [send]);

  // Release on the original channel before switching transports or unmounting.
  useEffect(() => {
    if (!enabled) return;
    return release;
  }, [enabled, release]);

  const toggle = () => {
    if (state === "off" && enabled) setState("armed");
    else release();
  };

  const handle = (event: PointerEvent) => {
    if (!enabled || state === "off") return false;
    if (event.type === "pointercancel") {
      release();
      return true;
    }
    const down = event.type === "pointerdown";
    const point = map(event.clientX, event.clientY, down);
    if (!point) return true;
    if (down) {
      if (!cursor.current) {
        cursor.current = point;
        send(point.x, point.y, BUTTON_LEFT);
        setState("holding");
      }
    } else if (cursor.current && finger.current) {
      const x = clamp(cursor.current.x + point.x - finger.current.x);
      const y = clamp(cursor.current.y + point.y - finger.current.y);
      if (x !== cursor.current.x || y !== cursor.current.y) {
        cursor.current = { x, y };
        send(x, y, BUTTON_LEFT);
      }
    } else return true;
    finger.current = event.type === "pointerup" ? null : point;
    return true;
  };

  return { state, toggle, release, handle };
}
