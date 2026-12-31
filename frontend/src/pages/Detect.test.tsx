// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { history } from "../lib/history";
import { result } from "../test/fixtures";
import Detect from "./Detect";

const health = {
  status: "ok",
  model: result.model,
  min_words: 10,
  max_chars: 50000,
  max_file_bytes: 1000000,
  supported_extensions: [".pdf"],
};

function json(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  user = userEvent.setup();
});

function renderPage() {
  const router = createMemoryRouter([{ path: "/", element: <Detect /> }]);
  return render(<RouterProvider router={router} />);
}

const engine = vi.hoisted(() => ({
  detectText: vi.fn(),
  detectFile: vi.fn(),
  status: { state: "ready" } as import("../lib/engine").EngineStatus,
  load: vi.fn(),
}));

vi.mock("../lib/engine", async (original) => {
  const actual = await original<typeof import("../lib/engine")>();
  return {
    ...actual,
    detectText: engine.detectText,
    detectFile: engine.detectFile,
    engine: {
      get status() {
        return engine.status;
      },
      load: engine.load,
      subscribe: () => () => {},
    },
  };
});

describe("Detect page (in-browser model)", () => {
  beforeEach(() => {
    history._reset();
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    vi.clearAllMocks();
    engine.status = { state: "ready" };
  });

  it("shows the loading progress next to the button", () => {
    engine.status = { state: "loading", loaded: 25e6, total: 125e6 };
    renderPage();
    // Once by the status line, once by the button.
    expect(screen.getAllByText("Loading the model: 25 of 125 MB")).toHaveLength(2);
  });

  it("drives the progress bar with scored batches", async () => {
    engine.status = { state: "ready", scored: { done: 8, total: 20 } };
    engine.detectText.mockReturnValue(new Promise(() => {}));
    renderPage();
    await user.click(screen.getByRole("button", { name: "AI sample" }));
    await user.click(screen.getByRole("button", { name: /analyse/i }));
    const bar = screen.getByRole("progressbar", { name: "Analysing" });
    expect(bar).toHaveAttribute("value", "8");
    expect(bar).toHaveAttribute("max", "20");
  });

  it("says when the text is over the character limit", () => {
    renderPage();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "word ".repeat(10_001) } });
    expect(screen.getByText(/^Over the 50\D?000 character limit/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /analyse/i })).toBeDisabled();
  });

  it("says that checked text is kept in History", () => {
    renderPage();
    expect(screen.getByText(/saved in this browser's/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("href", "/history");
  });

  it("analyses pasted text locally, shows the verdict and saves to history", async () => {
    engine.detectText.mockResolvedValue(result);
    renderPage();

    const analyse = screen.getByRole("button", { name: /analyse/i });
    expect(analyse).toBeDisabled();
    expect(screen.getByText(/never leaves this device/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mixed sample" }));
    await user.click(analyse);

    expect(
      await screen.findByRole("heading", { name: "Unsure" }),
    ).toBeInTheDocument();
    expect(history.list()[0].id).toBe(result.id);
    expect(engine.detectText.mock.calls[0][0]).toContain("bike");
  });

  it("downloads the model only once someone uses the detector", async () => {
    renderPage();
    expect(engine.load).not.toHaveBeenCalled();
    await user.click(screen.getByRole("textbox"));
    expect(engine.load).toHaveBeenCalled();
  });

  it("asks before a sample replaces typed text", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    renderPage();
    await user.type(screen.getByRole("textbox"), "my own words");
    await user.click(screen.getByRole("button", { name: "AI sample" }));
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByRole("textbox")).toHaveValue("my own words");
    vi.unstubAllGlobals();
  });

  it("shows the engine's validation message", async () => {
    const { EngineError } = await import("../lib/engine");
    engine.detectText.mockRejectedValue(
      new EngineError("Text must be at least 10 words long."),
    );
    renderPage();
    await user.click(screen.getByRole("button", { name: "AI sample" }));
    await user.click(screen.getByRole("button", { name: /analyse/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "at least 10 words",
    );
  });

  it("reads a dropped-in file locally", async () => {
    engine.detectFile.mockResolvedValue({
      ...result,
      source: "file",
      filename: "essay.pdf",
    });
    const { container } = renderPage();
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')!;
    await user.upload(
      input,
      new File(["%PDF"], "essay.pdf", { type: "application/pdf" }),
    );

    expect(screen.getByText("essay.pdf")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /analyse/i }));
    await waitFor(() => expect(engine.detectFile).toHaveBeenCalled());
  });
});

describe("Detect page (FastAPI backend)", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_URL", "http://api.test");
    history._reset();
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  async function renderServerPage() {
    const { default: Page } = await import("./Detect");
    const router = createMemoryRouter([{ path: "/", element: <Page /> }]);
    return render(<RouterProvider router={router} />);
  }

  it("posts the text to the API", async () => {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith("/health") ? json(health) : json(result),
    );
    await renderServerPage();
    expect(await screen.findByText("Model ready")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mixed sample" }));
    await user.click(screen.getByRole("button", { name: /analyse/i }));

    expect(
      await screen.findByRole("heading", { name: "Unsure" }),
    ).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "http://api.test/api/detect",
    )!;
    expect(JSON.parse(init.body).text).toContain("bike");
  });

  it("shows the server's error message", async () => {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith("/health")
        ? json(health)
        : json({ detail: "Too many requests. Try again in a minute." }, 429),
    );
    await renderServerPage();
    await user.click(screen.getByRole("button", { name: "AI sample" }));
    await user.click(screen.getByRole("button", { name: /analyse/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many requests",
    );
  });
});
