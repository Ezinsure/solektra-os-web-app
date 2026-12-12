import { TriangleAlert } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Changing this value clears a caught error, for example when the route changes. */
  resetKey?: string;
  scope?: "page" | "app";
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Details stay in the browser console for support. They are never shown to the user.
    console.error("Interface error", error, info.componentStack);
  }

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const isApp = this.props.scope === "app";
    return (
      <div role="alert" className={`grid place-items-center ${isApp ? "min-h-screen bg-cloud" : "min-h-[50vh]"} p-6`}>
        <div className="grid max-w-md gap-4 border border-line bg-surface p-6">
          <div className="flex items-center gap-3">
            <TriangleAlert size={20} className="text-amber-ink" aria-hidden="true" />
            <h1 className="text-[16px] font-semibold">Something went wrong on this screen</h1>
          </div>
          <p className="text-[14px] text-neutral">Your data is safe. Try again, or reload the page if the problem stays.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-control bg-primary px-3.5 py-2 text-[13px] font-medium text-on-accent hover:bg-primary-hover"
              onClick={() => this.setState({ error: null })}
            >
              Try again
            </button>
            <button type="button" className="rounded-control border border-line-strong px-3.5 py-2 text-[13px] font-medium" onClick={() => window.location.reload()}>
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
