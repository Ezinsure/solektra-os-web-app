import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// Pages load lazily, and the first one in a file compiles on demand. The default
// one-second wait made those first assertions flaky on a busy machine.
configure({ asyncUtilTimeout: 4000 });
