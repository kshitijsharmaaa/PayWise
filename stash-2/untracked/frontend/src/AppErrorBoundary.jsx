import { Component } from 'react';

export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-[#faf8f3] p-6 text-[#302d29]">
          <section role="alert" className="w-full max-w-lg rounded-2xl border border-[#e5ded1] bg-white p-8 text-center shadow-sm">
            <h1 className="text-2xl font-semibold">PayWise could not load this page</h1>
            <p className="mt-3 text-sm leading-6 text-[#777166]">
              A page error interrupted the workspace. Reload PayWise to try again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Reload PayWise
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
