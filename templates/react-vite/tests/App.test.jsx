// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import App from "../src/App.jsx";

afterEach(cleanup);

describe("generated application", () => {
  it("renders the project requirements", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "{{PROJECT_NAME}}" })).toBeTruthy();
    expect(screen.getByText({{PROJECT_DESCRIPTION_JSON}})).toBeTruthy();
    expect(screen.getByText({{FIRST_FEATURE_JSON}})).toBeTruthy();
  });
});
