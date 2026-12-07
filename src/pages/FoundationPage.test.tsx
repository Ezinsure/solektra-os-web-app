import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FoundationPage } from "./FoundationPage";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <FoundationPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FoundationPage", () => {
  it("shows the platform identity and a loading API state", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => undefined)),
    );
    renderPage();
    expect(screen.getByRole("heading", { name: "Solektra OS" })).toBeInTheDocument();
    expect(screen.getAllByText("Checking")).toHaveLength(2);
  });
});
