import React from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  stack: string;
  componentStack: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', stack: '', componentStack: '' };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
      stack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.setState({
      stack: error?.stack || '',
      componentStack: info?.componentStack || '',
    });
  }

  private handleDownloadDiagnostics = () => {
    const payload = {
      timestamp: new Date().toISOString(),
      message: this.state.message,
      stack: this.state.stack.slice(0, 4000),
      componentStack: this.state.componentStack.slice(0, 4000),
      route: typeof window !== 'undefined' ? window.location.pathname + window.location.hash : 'unknown',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      lang: typeof document !== 'undefined' ? document.documentElement.lang : 'en',
      note: 'Client diagnostics only — no API keys or credentials included.',
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `redsky86-diagnostics-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-rose-200 bg-white p-8 text-center dark:border-rose-900/50 dark:bg-slate-900"
        >
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Module encountered a display error
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {this.state.message}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                this.setState({ hasError: false, message: '', stack: '', componentStack: '' })
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload View
            </button>
            <button
              type="button"
              onClick={this.handleDownloadDiagnostics}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Download Diagnostics
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
