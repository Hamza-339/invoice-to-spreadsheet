import { afterEach } from "vitest";

// Only jsdom-environment test files render to a document; domain tests run under node
// and have nothing to clean up.
if (typeof document !== "undefined") {
  const { cleanup } = await import("@testing-library/react");
  afterEach(() => {
    cleanup();
  });
}
