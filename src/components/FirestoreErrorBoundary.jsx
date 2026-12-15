import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class FirestoreErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao sincronizar com o banco de dados.'
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Ocorreu um problema ao conectar ou validar dados no banco em nuvem.';
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendly = 'Limite diário gratuito do banco de dados atingido. A cota é renovada automaticamente no dia seguinte.';
      } else if (this.state.errorMessage.includes('Missing or insufficient permissions')) {
        friendly = 'Permissão negada no banco de dados. Verifique se está conectado com a conta Google autorizada da clínica.';
      }

      return (
        <div className="min-h-screen bg-[#faf7f7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#eadce0] shadow-lg p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base text-[#261c1a]">
                  Falha na Conexão com o Banco de Dados
                </h2>
                <p className="text-xs text-[#6b5a58]">{friendly}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-sm font-semibold py-2.5 px-4 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar Sistema
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
