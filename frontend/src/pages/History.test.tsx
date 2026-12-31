// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { history } from "../lib/history";
import { result } from "../test/fixtures";
import History from "./History";

describe("History page", () => {
  beforeEach(() => history._reset());

  it("shows the AI score, not a 0% share, for an unsure document", () => {
    history.add({ ...result, ai_sentence_share: 0 });
    render(
      <MemoryRouter>
        <History />
      </MemoryRouter>,
    );
    expect(screen.getByText("81%")).toBeInTheDocument();
    expect(screen.getByText("Unsure")).toBeInTheDocument();
  });
});
