import React, { useState } from 'react';
import { Download, Smartphone, Monitor, CheckCircle, X, Share, PlusSquare } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ variant = 'header', className = '' }) {
  const { isInstallable, isInstalled, isStandalone, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  // If already running inside standalone app mode, hide or don't prompt
  if (isStandalone || isInstalled) {
    if (variant === 'sidebar') {
      return (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1b1312]/70 border border-[#3a2b28] text-xs text-[#e6cdd0]">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">App Instalado & Ativo</span>
        </div>
      );
    }
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={installing}
          className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#34181f] hover:bg-[#4d1f2b] text-[#f4eaec] border border-[#722637]/60 text-xs font-semibold shadow-xs transition-all cursor-pointer ${className}`}
          title="Instalar Sttudio Sorriso no seu Celular ou Computador"
        >
          <span className="flex items-center gap-2">
            <Download className="w-4 h-4 text-[#e6cdd0]" />
            <span>Instalar App PWA</span>
          </span>
          <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-[#722637] text-white">
            App
          </span>
        </button>

        {showGuideModal && <InstallGuideModal onClose={() => setShowGuideModal(false)} isIOS={isIOS} />}
      </>
    );
  }

  // Header / Topbar variant
  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        disabled={installing}
        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#fdf2f4] hover:bg-[#f6e1e5] border border-[#e6cdd0] text-[#722637] text-xs font-semibold shadow-2xs transition-colors cursor-pointer ${className}`}
        title="Instalar Sttudio Sorriso no Computador ou Celular"
      >
        <Download className="w-4 h-4 text-[#722637]" />
        <span className="hidden lg:inline">{isInstallable ? 'Instalar App' : 'App PWA'}</span>
        <span className="lg:hidden text-xs">Instalar</span>
      </button>

      {showGuideModal && <InstallGuideModal onClose={() => setShowGuideModal(false)} isIOS={isIOS} />}
    </>
  );
}

function InstallGuideModal({ onClose, isIOS }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1b1312]/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[var(--border-hairline)] shadow-2xl overflow-hidden text-[var(--ink-primary)]">
        {/* Modal Header */}
        <div className="bg-[#722637] p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Download className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-display font-bold text-base leading-tight">Instalar Sttudio Sorriso</h3>
              <p className="text-xs text-[#e6cdd0]">Acesse direto da Área de Trabalho ou Celular</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-sm">
          <p className="text-xs text-[var(--ink-secondary)]">
            O <strong>Sttudio Sorriso</strong> é um Progressive Web App (PWA) de alta performance. Funciona perfeitamente em <strong>computadores (Windows/Mac/Linux)</strong> e em <strong>celulares (Android e iOS)</strong>, inclusive com carregamento instantâneo offline.
          </p>

          {isIOS ? (
            <div className="p-4 rounded-xl bg-[#fdf9fa] border border-[#eadce0] space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-[#722637] text-xs uppercase tracking-wider">
                <Smartphone className="w-4 h-4" /> No iPhone ou iPad (Safari):
              </div>
              <ol className="list-decimal list-inside text-xs space-y-1.5 text-[var(--ink-secondary)]">
                <li>
                  Toque no botão <Share className="w-3.5 h-3.5 inline mx-1 text-[#722637]" /> <strong>Compartilhar</strong> na barra do Safari.
                </li>
                <li>
                  Role as opções para baixo e selecione <PlusSquare className="w-3.5 h-3.5 inline mx-1 text-[#722637]" /> <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Toque em <strong>Adicionar</strong> no canto superior direito.
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-[#fdf9fa] border border-[#eadce0] space-y-2">
                <div className="flex items-center gap-2 font-semibold text-[#722637] text-xs">
                  <Monitor className="w-4 h-4 text-[#722637]" /> No Computador (Chrome / Edge / Opera):
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Clique no ícone de <strong>instalar (computador com seta)</strong> na barra de endereços do seu navegador ou abra o menu do navegador (três pontinhos) e clique em <strong>"Instalar Sttudio Sorriso..."</strong>.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#fdf9fa] border border-[#eadce0] space-y-2">
                <div className="flex items-center gap-2 font-semibold text-[#722637] text-xs">
                  <Smartphone className="w-4 h-4 text-[#722637]" /> No Celular Android:
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Abra o menu do Chrome (três pontinhos) e toque em <strong>"Instalar aplicativo"</strong> ou <strong>"Adicionar à tela inicial"</strong>.
                </p>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-[#722637] hover:bg-[#5a1d2b] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              Entendi, fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
