import React from 'react';

export default class FirestoreErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    let parsedMessage = error?.message || 'Ocorreu um erro inesperado ao comunicar com o banco de dados.';
    try {
      const parsed = JSON.parse(parsedMessage);
      if (parsed?.error) {
        parsedMessage = `Erro de permissão ou sincronização (${parsed.operationType || 'operação'}): ${parsed.error}`;
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message: parsedMessage };
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary capturou erro:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#faf7f7] flex items-center justify-center p-6 font-sans text-[#1b1312]">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#e6cdd0] shadow-lg p-6 space-y-4">
            <h2 className="text-lg font-display font-bold text-[#722637]">
              Atenção na sincronização de dados
            </h2>
            <p className="text-sm text-[#5e4b49] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold cursor-pointer"
            >
              Recarregar sistema
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
