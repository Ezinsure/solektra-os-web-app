import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// Pages load lazily, and the first one in a file compiles on demand. The default
// one-second wait made those first assertions flaky on a busy machine.
configure({ asyncUtilTimeout: 4000 });

// jsdom does no layout. ProseMirror asks for rectangles when it scrolls the cursor into view,
// so give it empty ones. Without these, typing in the editor throws after the test has passed.
const emptyRect = { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, toJSON: () => ({}) } as DOMRect;
if (typeof Range !== "undefined") {
  Range.prototype.getBoundingClientRect = () => emptyRect;
  Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} }) as unknown as DOMRectList;
}
if (typeof document !== "undefined") {
  document.elementFromPoint = () => null;
}
