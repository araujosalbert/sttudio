import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class FirestoreErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      parsedInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    const raw = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
    let parsedInfo = null;
    try {
      const candidate = JSON.parse(raw);
      if (candidate && typeof candidate === 'object' && 'operationType' in candidate) {
        parsedInfo = candidate;
      }
    } catch {}
    return {
      hasError: true,
      errorMessage: raw,
      parsedInfo,
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('FirestoreErrorBoundary capturou erro:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '', parsedInfo: null });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { parsedInfo, errorMessage } = this.state;
    const isPermissionError =
      (parsedInfo?.error || errorMessage || '').toLowerCase().includes('permission') ||
      (parsedInfo?.error || errorMessage || '').toLowerCase().includes('insufficient');

    return (
      <div className="min-h-screen bg-[#faf7f7] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-[#e6cdd0] shadow-md p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#261c1a]">
                {isPermissionError
                  ? 'Permissão de acesso ao banco online'
                  : 'Não foi possível carregar os dados online'}
              </h1>
              <p className="text-xs text-[#6f5a57]">
                {isPermissionError
                  ? 'Verifique se você entrou com a conta Google autorizada da clínica (sttudiosorriso@gmail.com).'
                  : 'Ocorreu uma falha ao sincronizar com o banco de dados em nuvem.'}
              </p>
            </div>
          </div>

          {parsedInfo && (
            <div className="rounded-xl bg-[#faf7f7] border border-[#e6cdd0] p-3 text-xs text-[#4e3d3b] space-y-1">
              <div>
                <strong>Operação:</strong> {parsedInfo.operationType}
              </div>
              {parsedInfo.path && (
                <div className="break-all">
                  <strong>Caminho:</strong> {parsedInfo.path}
                </div>
              )}
              {parsedInfo.authInfo?.email && (
                <div>
                  <strong>Conta Google:</strong> {parsedInfo.authInfo.email}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={this.handleReload}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold py-3 px-4 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Recarregar sistema
          </button>
        </div>
      </div>
    );
  }
}
