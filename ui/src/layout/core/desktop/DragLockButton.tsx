import { useReactAt } from "i18n-auto-extractor/react";
import { LuLock, LuMousePointer2, LuLockOpen } from "react-icons/lu";

import type { useDragLock } from "./hooks/useDragLock";

export function DragLockButton({ lock }: { lock: ReturnType<typeof useDragLock> }) {
  const { $at } = useReactAt();
  const active = lock.state !== "off";
  const Icon = lock.state === "holding" ? LuLockOpen : active ? LuMousePointer2 : LuLock;
  return (
    <button
      type="button"
      aria-label={$at("Drag lock")}
      aria-pressed={active}
      // A browser may suppress the synthetic click just after a swipe.
      // Handle touch release directly, leaving normal click for mouse and keyboard.
      onPointerUp={event => {
        if (event.pointerType === "touch" && event.isPrimary) lock.toggle();
      }}
      onClick={event => {
        if (
          event.detail === 0 ||
          (event.nativeEvent as PointerEvent).pointerType === "mouse"
        )
          lock.toggle();
      }}
      style={{ touchAction: "manipulation" }}
      className={`pointer-events-auto absolute top-24 right-3 z-40 flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white shadow-sm ${active ? "bg-blue-600" : "bg-slate-900/75"}`}
    >
      <Icon aria-hidden className="size-4" />
      {lock.state === "holding"
        ? $at("Release drag")
        : active
          ? $at("Touch the start point")
          : $at("Drag lock")}
    </button>
  );
}
