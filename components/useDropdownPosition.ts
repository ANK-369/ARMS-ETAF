import { useState, useLayoutEffect, useEffect, useCallback, RefObject } from 'react';

export const CUSTOM_SELECT_OPEN_EVENT = 'arms-custom-select-open';

export const DROPDOWN_BOTTOM_SAFE_MARGIN = 96;
export const DROPDOWN_TOP_MARGIN = 8;
export const DROPDOWN_SIDE_MARGIN = 8;
export const DROPDOWN_FLIP_THRESHOLD = 240;
export const DROPDOWN_MIN_HEIGHT = 160;
export const DROPDOWN_MAX_HEIGHT = 320;

export interface DropdownRect {
  top: number;
  bottom: number;
  left: number;
  width: number;
}

export interface DropdownPositionInput {
  rect: DropdownRect;
  viewportW: number;
  viewportH: number;
  layoutViewportH: number;
  vpOffsetTop?: number;
  stickyHeaderBottom?: number;
  minWidth?: number;
  gap?: number;
}

export interface DropdownPositionResult {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

export function computeDropdownPosition({
  rect,
  viewportW,
  viewportH,
  layoutViewportH,
  vpOffsetTop = 0,
  stickyHeaderBottom = 0,
  minWidth = 0,
  gap = 6,
}: DropdownPositionInput): DropdownPositionResult {
  const topSafe =
    stickyHeaderBottom > 0
      ? Math.max(DROPDOWN_TOP_MARGIN, Math.round(stickyHeaderBottom) + DROPDOWN_TOP_MARGIN)
      : DROPDOWN_TOP_MARGIN;
  const vpBottom = vpOffsetTop + viewportH;
  const spaceBelow = Math.max(0, vpBottom - rect.bottom - DROPDOWN_BOTTOM_SAFE_MARGIN - gap);
  const spaceAbove = Math.max(0, rect.top - topSafe - gap);
  const openUpward = spaceBelow < DROPDOWN_FLIP_THRESHOLD && spaceAbove > spaceBelow;
  const availableSpace = openUpward ? spaceAbove : spaceBelow;
  const maxHeight = Math.max(
    DROPDOWN_MIN_HEIGHT,
    Math.min(DROPDOWN_MAX_HEIGHT, Math.floor(availableSpace))
  );
  const desiredWidth = Math.max(rect.width, minWidth);
  const width = Math.min(Math.max(0, viewportW - DROPDOWN_SIDE_MARGIN * 2), desiredWidth);

  let left = rect.left;
  if (left + width > viewportW - DROPDOWN_SIDE_MARGIN) {
    left = Math.max(DROPDOWN_SIDE_MARGIN, viewportW - width - DROPDOWN_SIDE_MARGIN);
  }
  if (left < DROPDOWN_SIDE_MARGIN) {
    left = DROPDOWN_SIDE_MARGIN;
  }

  return openUpward
    ? {
        bottom: layoutViewportH - rect.top + gap,
        left,
        width,
        maxHeight,
        openUpward: true,
      }
    : {
        top: rect.bottom + gap,
        left,
        width,
        maxHeight,
        openUpward: false,
      };
}

function getStickyHeaderBottom(triggerEl: HTMLElement): number {
  if (triggerEl.closest('[role="dialog"], .arms-modal-panel, .arms-modal-backdrop')) {
    return 0;
  }
  const headers = document.querySelectorAll('header, [data-sticky-header]');
  let maxBottom = 0;
  headers.forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return;
    }
    const r = node.getBoundingClientRect();
    if (r.height > 0 && r.top <= 4 && r.bottom > 0 && r.bottom < 160) {
      if (r.bottom > maxBottom) maxBottom = r.bottom;
    }
  });
  return maxBottom;
}

interface UseDropdownPositionOptions {
  isOpen: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  minWidth?: number;
  gap?: number;
  enabled?: boolean;
  recalcKey?: number | string;
}

export function useDropdownPosition({
  isOpen,
  triggerRef,
  menuRef,
  minWidth = 0,
  gap = 6,
  enabled = true,
  recalcKey,
}: UseDropdownPositionOptions) {
  const [position, setPosition] = useState<DropdownPositionResult | null>(null);

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vv = window.visualViewport;
    const viewportW = vv?.width ?? window.innerWidth;
    const viewportH = vv?.height ?? window.innerHeight;
    const vpOffsetTop = vv?.offsetTop ?? 0;
    const layoutViewportH = window.innerHeight;
    const stickyHeaderBottom = getStickyHeaderBottom(el);

    const next = computeDropdownPosition({
      rect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        width: rect.width,
      },
      viewportW,
      viewportH,
      layoutViewportH,
      vpOffsetTop,
      stickyHeaderBottom,
      minWidth,
      gap,
    });
    setPosition(next);
  }, [triggerRef, minWidth, gap]);

  useLayoutEffect(() => {
    if (enabled && isOpen) {
      updatePosition();
    } else if (!isOpen) {
      setPosition(null);
    }
  }, [enabled, isOpen, recalcKey, updatePosition]);

  useEffect(() => {
    if (!enabled || !isOpen || typeof window === 'undefined') return;

    const handleReposition = (event: Event) => {
      if (
        event.type === 'scroll' &&
        menuRef.current &&
        event.target instanceof Node &&
        menuRef.current.contains(event.target)
      ) {
        return;
      }
      updatePosition();
    };

    const vv = window.visualViewport;
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    vv?.addEventListener('resize', handleReposition);
    vv?.addEventListener('scroll', handleReposition);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      vv?.removeEventListener('resize', handleReposition);
      vv?.removeEventListener('scroll', handleReposition);
    };
  }, [enabled, isOpen, menuRef, updatePosition]);

  return { position, updatePosition };
}
