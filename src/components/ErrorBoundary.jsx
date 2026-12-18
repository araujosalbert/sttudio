import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    let message = 'Ocorreu um erro inesperado ao exibir o sistema.';
    if (error instanceof Error && error.message) {
      try {
        const parsed = JSON.parse(error.message);
        if (parsed && parsed.operationType) {
          message = `Erro de permissão ou comunicação com o banco online (${parsed.operationType}). Verifique se sua conta está autorizada.`;
        } else {
          message = error.message;
        }
      } catch {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-sttudio-rose-gradient p-6 font-sans text-[#261c1a]">
          <div className="bg-white rounded-2xl border border-[#eadce0] shadow-md max-w-md w-full p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-rose-600" />
            </div>
            <h2 className="font-display font-bold text-lg">Não foi possível carregar esta tela</h2>
            <p className="text-sm text-[#5e4b49]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 px-4 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar aplicação</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
