import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[App ErrorBoundary]', error.name, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#E2E6E3] flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-white border border-[#727F77] rounded-[2px] shadow-lg overflow-hidden text-center">
            <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center justify-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-[#FBE39E] shrink-0" />
              <h1 className="text-[12.5px] font-semibold text-white">
                Terjadi Gangguan Tampilan
              </h1>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-[12px] text-[#44514A] leading-relaxed">
                Halaman mengalami kendala tak terduga. Silakan muat ulang halaman untuk melanjutkan.
              </p>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-2 w-full h-8 px-4 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Muat Ulang Halaman</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
