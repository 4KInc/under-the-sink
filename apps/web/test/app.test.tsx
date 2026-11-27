import { render, screen } from "@testing-library/preact";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { App } from "../src/app";

describe("App shell", () => {
  it("renders the title with no axe violations", async () => {
    const { container } = render(<App />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Under the Sink");
    const result = await axe.run(container, { rules: { region: { enabled: false } } });
    expect(result.violations).toEqual([]);
  });
});
