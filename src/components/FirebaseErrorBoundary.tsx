import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Something interrupted your session. Please reload to continue.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        readable = 'Your account session could not sync saved items right now.';
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return {
      hasError: true,
      message: readable,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF6EF] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#FFFDF9] border border-[#C8913A]/25 p-8 text-center space-y-4 shadow-sm">
            <h1 className="font-serif text-2xl font-semibold text-[#3E2723]">
              Groundwork Coffee
            </h1>
            <p className="text-sm text-[#52443D] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-medium hover:bg-[#4D2814] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
