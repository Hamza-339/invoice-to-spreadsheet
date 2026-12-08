// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "./StatusBadge";

describe("StatusBadge", () => {
  it.each(["Processing", "Ok", "Flagged", "Failed"] as const)(
    "renders the %s label",
    (status) => {
      render(<StatusBadge status={status} />);

      expect(screen.getByText(status)).toBeTruthy();
    },
  );
});
