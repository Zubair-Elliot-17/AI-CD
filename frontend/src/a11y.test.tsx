// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Layout } from "./components/Layout";
import Benchmarks from "./pages/Benchmarks";
import Detect from "./pages/Detect";

function renderAt(path: string) {
  const router = createMemoryRouter(
    [{ element: <Layout />, children: [{ path: "/", element: <Detect /> }, { path: "/benchmarks", element: <Benchmarks /> }] }],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

describe("accessibility", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    window.scrollTo = vi.fn();
  });

  it("offers a skip link to the text box", () => {
    renderAt("/");
    const link = screen.getByRole("link", { name: "Skip to the text box" });
    expect(link).toHaveAttribute("href", "#checker");
    expect(screen.getByRole("textbox")).toHaveAttribute("id", "checker");
    expect(screen.getAllByRole("link")[0]).toBe(link);
  });

  it("skips to the content on other pages, where tables are labelled, focusable regions", () => {
    const { container } = renderAt("/benchmarks");
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
    const tables = container.querySelectorAll("table");
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      const region = table.parentElement!;
      expect(region).toHaveAttribute("role", "region");
      expect(region).toHaveAttribute("tabindex", "0");
      expect(region.getAttribute("aria-label")).toBeTruthy();
    }
  });
});
