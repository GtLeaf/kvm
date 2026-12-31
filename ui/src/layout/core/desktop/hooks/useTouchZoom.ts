import { useEffect, useRef, useState } from "react";

import { useSettingsStore } from "@/hooks/stores";
import { accumulateScroll, clampWheelNotches } from "@/utils/touchScroll";

export type TouchScrollHandler = (wheelY: number, wheelX: number) => void;

// The View Scale outlives the session: a refresh used to drop the user back to 1x,
// which on a phone means repeating the pinch that was set up once on purpose.
const VIEW_STATE_KEY = "videoViewState";
const VIEW_STATE_SAVE_DELAY_MS = 250;
const MAX_SCALE = 4;

interface ViewState {
  scale: number;
  tx: number;
  ty: number;
}

const readViewState = (): ViewState => {
  const fallback: ViewState = { scale: 1, tx: 0, ty: 0 };
  try {
    const raw = window.localStorage.getItem(VIEW_STATE_KEY);
    if (!raw) return fallback;
    const stored = JSON.parse(raw) as Partial<ViewState>;
    const scale = Number(stored.scale);
    if (!Number.isFinite(scale)) return fallback;
    const tx = Number(stored.tx);
    const ty = Number(stored.ty);
    return {
      scale: Math.max(1, Math.min(MAX_SCALE, scale)),
      tx: Number.isFinite(tx) ? tx : 0,
      ty: Number.isFinite(ty) ? ty : 0,
    };
  } catch {
    return fallback;
  }
};

// Single touches always belong to the remote pointer. Two fingers control
// the viewport or the wheel, except on a native multi-contact HID surface.
export const useTouchZoom = (
  containerRef: React.RefObject<HTMLDivElement>,
  gestureEnabled = true,
  onTouchScroll?: TouchScrollHandler,
) => {
  const nativeTouch = useSettingsStore(state => state.mouseMode === "touch-screen");
  const localZoom = gestureEnabled;
  const localScroll = !gestureEnabled;
  const [restoredView] = useState(readViewState);
  const [mobileScale, setMobileScale] = useState(restoredView.scale);
  const [mobileTx, setMobileTx] = useState(restoredView.tx);
  const [mobileTy, setMobileTy] = useState(restoredView.ty);
  const activeTouchPointers = useRef(new Map<number, { x: number; y: number }>());
  // Keep ownership until *all* fingers lift. Otherwise the last finger of a
  // pinch can turn into a new drag, especially when it ends outside the video.
  const multiTouchActive = useRef(false);
  const onMultiTouchStart = useRef<(() => void) | null>(null);
  const pinch = useRef<{
    distance: number;
    scale: number;
    centerX: number;
    centerY: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  // Zoom Lock state: centroid tracking, per-axis remainder and the coalesced
  // report that goes out at most once per frame.
  const lastCentroid = useRef<{ x: number; y: number; time: number } | null>(null);
  const scrollRemainder = useRef({ x: 0, y: 0 });
  const pendingScroll = useRef({ x: 0, y: 0 });
  const scrollFrame = useRef<number | null>(null);
  const scrollStartedOnVideo = useRef(false);
  const scrollHandler = useRef(onTouchScroll);

  useEffect(() => {
    scrollHandler.current = onTouchScroll;
  }, [onTouchScroll]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const abortController = new AbortController();
    const signal = abortController.signal;
    const isPointInVideo = (x: number, y: number) => {
      const video = el.querySelector("video") as HTMLVideoElement | null;
      if (!video) return false;
      const vRect = video.getBoundingClientRect();
      return x >= vRect.left && x <= vRect.right && y >= vRect.top && y <= vRect.bottom;
    };

    const centroid = () => {
      const pts = Array.from(activeTouchPointers.current.values());
      if (pts.length < 2) return null;
      let x = 0;
      let y = 0;
      for (const pt of pts) {
        x += pt.x;
        y += pt.y;
      }
      return { x: x / pts.length, y: y / pts.length };
    };

    const flushScroll = () => {
      scrollFrame.current = null;
      const handler = scrollHandler.current;
      const pending = pendingScroll.current;
      pendingScroll.current = { x: 0, y: 0 };
      if (!handler) return;
      const wheelY = clampWheelNotches(pending.y);
      const wheelX = clampWheelNotches(pending.x);
      if (wheelY === 0 && wheelX === 0) return;
      handler(wheelY, wheelX);
    };

    const queueScroll = (wheelY: number, wheelX: number) => {
      if (wheelY === 0 && wheelX === 0) return;
      const pending = pendingScroll.current;
      pending.y = clampWheelNotches(pending.y + wheelY);
      pending.x = clampWheelNotches(pending.x + wheelX);
      if (scrollFrame.current !== null) return;
      scrollFrame.current = requestAnimationFrame(flushScroll);
    };

    const resetScrollGesture = () => {
      lastCentroid.current = null;
      scrollRemainder.current = { x: 0, y: 0 };
      scrollStartedOnVideo.current = false;
    };

    const startScrollGesture = (event: PointerEvent) => {
      const center = centroid();
      if (!center) return false;
      lastCentroid.current = { ...center, time: event.timeStamp };
      scrollRemainder.current = { x: 0, y: 0 };
      scrollStartedOnVideo.current = isPointInVideo(center.x, center.y);
      return scrollStartedOnVideo.current;
    };

    const trackScrollGesture = (event: PointerEvent) => {
      const center = centroid();
      if (!center) return false;
      const prev = lastCentroid.current;
      lastCentroid.current = { ...center, time: event.timeStamp };
      if (!prev) return false;

      const dx = center.x - prev.x;
      const dy = center.y - prev.y;
      if (dx === 0 && dy === 0) return false;

      const elapsed = Math.max(1, event.timeStamp - prev.time);
      const speed = Math.hypot(dx, dy) / elapsed;

      const vertical = accumulateScroll(dy, scrollRemainder.current.y, speed);
      scrollRemainder.current.y = vertical.remainderPx;
      const horizontal = accumulateScroll(dx, scrollRemainder.current.x, speed);
      scrollRemainder.current.x = horizontal.remainderPx;

      queueScroll(vertical.ticks, horizontal.ticks);
      return true;
    };

    const pointers = activeTouchPointers.current;
    const distance = () => {
      const [a, b] = pointers.values();
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const beginPinch = () => {
      const center = centroid();
      const rect = el.getBoundingClientRect();
      if (!center || !el.clientWidth) return;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const parent = el.parentElement!.getBoundingClientRect();
      pinch.current = {
        distance: Math.max(1, distance()),
        scale: rect.width / el.clientWidth,
        centerX: parent.left + parent.width / 2,
        centerY: parent.top + parent.height / 2,
        offsetX: center.x - x,
        offsetY: center.y - y,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || nativeTouch) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size < 2) return;
      if (!multiTouchActive.current) onMultiTouchStart.current?.();
      multiTouchActive.current = true;
      if (localZoom) beginPinch();
      else startScrollGesture(e);
      e.preventDefault();
      e.stopPropagation();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!multiTouchActive.current) return;
      const start = pinch.current;
      const center = centroid();
      if (start && center && pointers.size === 2) {
        // Keep the point under the fingers stationary while scaling, then
        // translate by their shared movement. Bounds are in viewport pixels.
        const scale = Math.max(
          1,
          Math.min(MAX_SCALE, (start.scale * distance()) / start.distance),
        );
        const ratio = scale / start.scale;
        const bound = (delta: number, size: number) => {
          const limit = (size * (scale - 1)) / 2;
          return Math.max(-limit, Math.min(limit, delta));
        };
        setMobileScale(scale);
        setMobileTx(
          bound(center.x - start.centerX - start.offsetX * ratio, el.clientWidth),
        );
        setMobileTy(
          bound(center.y - start.centerY - start.offsetY * ratio, el.clientHeight),
        );
      } else if (localScroll && scrollStartedOnVideo.current) {
        trackScrollGesture(e);
      }
      e.preventDefault();
      e.stopPropagation();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || !multiTouchActive.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (pointers.size < 2) {
        pinch.current = null;
        resetScrollGesture();
      } else if (localZoom) beginPinch();
      else startScrollGesture(e);
      if (!pointers.size) multiTouchActive.current = false;
    };

    const cancel = () => {
      pointers.clear();
      multiTouchActive.current = false;
      pinch.current = null;
      resetScrollGesture();
      if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
      pendingScroll.current = { x: 0, y: 0 };
    };
    window.addEventListener("blur", cancel, { signal });
    document.addEventListener("visibilitychange", cancel, { signal });

    // Capture before video listeners can turn a two-finger gesture into a click.
    const capture = { signal, capture: true };
    el.addEventListener("pointerdown", onPointerDown, capture);
    el.addEventListener("pointermove", onPointerMove, capture);
    el.addEventListener("pointerup", onPointerUp, capture);
    el.addEventListener("pointercancel", onPointerUp, capture);
    // The video surface is an input device, not a document: a native context menu
    // on long press both covers the stream and cancels the pointer stream that
    // the gesture needs to finish its own click.
    const onContextMenu = (e: Event) => e.preventDefault();
    el.addEventListener("contextmenu", onContextMenu, { signal });

    return () => {
      abortController.abort();
      cancel();
    };
  }, [containerRef, nativeTouch, localZoom, localScroll]);

  const resetTransform = () => {
    pinch.current = null;
    setMobileScale(1);
    setMobileTx(0);
    setMobileTy(0);
  };

  // Turning the toggle off only stops the view from capturing two fingers; it
  // must not undo what the user already zoomed to.

  // Storing every pinch sample would mean one synchronous write per pointermove,
  // so the settled value is written once the gesture stops moving.
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      try {
        if (mobileScale <= 1 && mobileTx === 0 && mobileTy === 0) {
          window.localStorage.removeItem(VIEW_STATE_KEY);
          return;
        }
        const state: ViewState = { scale: mobileScale, tx: mobileTx, ty: mobileTy };
        window.localStorage.setItem(VIEW_STATE_KEY, JSON.stringify(state));
      } catch {
        // Storage can be unavailable (private mode); the view is then session
        // scoped and behaves exactly as it did before.
      }
    }, VIEW_STATE_SAVE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [mobileScale, mobileTx, mobileTy]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (!cw || !ch) return;
    const maxX = (cw * (mobileScale - 1)) / 2;
    const maxY = (ch * (mobileScale - 1)) / 2;
    setMobileTx(x => Math.max(-maxX, Math.min(maxX, x)));
    setMobileTy(y => Math.max(-maxY, Math.min(maxY, y)));
  }, [mobileScale, containerRef]);

  return {
    mobileScale,
    mobileTx,
    mobileTy,
    onMultiTouchStart,
    resetTransform,
  };
};
