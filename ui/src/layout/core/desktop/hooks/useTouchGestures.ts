import { useCallback, useEffect, useRef } from "react";

import {
  BUTTON_LEFT,
  BUTTON_RIGHT,
  LONG_PRESS_MS,
  LONG_PRESS_VIBRATION_MS,
  createTouchGestureState,
  isBeyondDeadZone,
  isWithinDoubleTapWindow,
  remainingTapGap,
  smoothToward,
} from "@/utils/touchGesture";

export type TouchEmit = (clientX: number, clientY: number, buttons: number) => void;

interface Options {
  emit: TouchEmit;
  tapToClick: boolean;
}

export const useTouchGestures = ({ emit, tapToClick }: Options) => {
  const gesture = useRef<ReturnType<typeof createTouchGestureState> | null>(null);
  const longPressTimer = useRef<number | undefined>(undefined);
  const pendingTap = useRef<{ timer: number; click: () => void } | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number } | null>(null);
  const emitRef = useRef(emit);
  emitRef.current = emit;

  const reset = useCallback(() => {
    clearTimeout(longPressTimer.current);
    clearTimeout(pendingTap.current?.timer);
    pendingTap.current = null;
    const state = gesture.current;
    if (state?.leftButtonActive || state?.rightButtonActive) {
      emitRef.current(state.x, state.y, 0);
    }
    gesture.current = null;
    lastTap.current = null;
  }, []);

  useEffect(() => reset, [reset]);

  // A touch starts as a candidate. Only a move beyond the dead zone, a long
  // press, or a completed tap decides its button. Pinching must never click.
  const handleDown = (event: PointerEvent) => {
    const { clientX: x, clientY: y, timeStamp } = event;
    const previous = lastTap.current;
    if (gesture.current) reset();
    // Finish the previous tap before starting a new stroke. An outstanding
    // delayed release must never interrupt the next drag.
    if (pendingTap.current) {
      clearTimeout(pendingTap.current.timer);
      pendingTap.current.click();
    }
    const state = {
      ...createTouchGestureState(),
      anchorX: x,
      anchorY: y,
      x,
      y,
      startedAt: timeStamp,
      doubleTap:
        !!previous &&
        isWithinDoubleTapWindow(previous.time, timeStamp) &&
        !isBeyondDeadZone(previous.x, previous.y, x, y),
    };
    gesture.current = state;
    longPressTimer.current = window.setTimeout(() => {
      state.rightButtonActive = true;
      emitRef.current(x, y, BUTTON_RIGHT);
      navigator.vibrate?.(LONG_PRESS_VIBRATION_MS);
    }, LONG_PRESS_MS);
  };

  const handleMove = (event: PointerEvent) => {
    const state = gesture.current;
    if (!state) return;
    if (!state.moved) {
      if (!isBeyondDeadZone(state.anchorX, state.anchorY, event.clientX, event.clientY))
        return;
      clearTimeout(longPressTimer.current);
      state.moved = true;
      if (!state.rightButtonActive && (tapToClick || state.doubleTap)) {
        state.leftButtonActive = true;
        emit(state.anchorX, state.anchorY, BUTTON_LEFT);
      }
    }
    state.x = smoothToward(state.x, event.clientX);
    state.y = smoothToward(state.y, event.clientY);
    emit(
      state.x,
      state.y,
      state.rightButtonActive ? BUTTON_RIGHT : state.leftButtonActive ? BUTTON_LEFT : 0,
    );
  };

  const handleUp = (event: PointerEvent) => {
    if (event.type === "pointercancel") return reset();
    const state = gesture.current;
    if (!state) return;
    clearTimeout(longPressTimer.current);
    gesture.current = null;
    const { clientX: x, clientY: y, timeStamp } = event;
    if (state.moved || state.rightButtonActive) {
      // Send the final position *before* releasing. Smoothing can still be
      // several pixels behind when a fast drag ends.
      if (state.moved)
        emit(
          x,
          y,
          state.rightButtonActive
            ? BUTTON_RIGHT
            : state.leftButtonActive
              ? BUTTON_LEFT
              : 0,
        );
      if (state.leftButtonActive || state.rightButtonActive) emit(x, y, 0);
      lastTap.current = null;
      return;
    }
    const wait = remainingTapGap(lastTap.current?.time ?? 0, timeStamp);
    lastTap.current = { x, y, time: timeStamp };
    const click = () => {
      pendingTap.current = null;
      if (tapToClick) emitRef.current(x, y, BUTTON_LEFT);
      emitRef.current(x, y, 0);
    };
    if (wait > 0) pendingTap.current = { timer: window.setTimeout(click, wait), click };
    else click();
  };

  return { handleDown, handleMove, handleUp, reset };
};
