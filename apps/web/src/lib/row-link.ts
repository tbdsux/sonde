import type { MouseEvent as ReactMouseEvent } from "react";

// Mouse users can click anywhere on a row to open it: its [data-row-target] (an Edit sheet button) if it has one, else
// its first link. Keyboard and screen-reader users use that control directly. Clicks on a control, from a portal (such
// as an open sheet), or that end a text selection are left alone.
export function openRowLink(event: ReactMouseEvent<HTMLTableRowElement>) {
  const { target, currentTarget, metaKey, ctrlKey, shiftKey, altKey } = event;

  if (
    !(target instanceof Element) ||
    !currentTarget.contains(target) ||
    target.closest("a, button, input, select, textarea") ||
    window.getSelection()?.isCollapsed === false
  ) {
    return;
  }

  // Replays the modifiers, so cmd/ctrl-click on a row opens a new tab like it does on the link.
  (currentTarget.querySelector("[data-row-target]") ?? currentTarget.querySelector("a"))?.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, metaKey, ctrlKey, shiftKey, altKey }),
  );
}
