
import React from 'react';
import { useTheme } from '../lib/theme';

interface NavbarProps {
  children?: React.ReactNode;
  activeView: string;
  setView: (view: any) => void;
  onLogout: () => void;
  userName: string;
  onOpenNotes: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ activeView, setView, onLogout, userName, onOpenNotes, children }) => {
  const { theme, toggle } = useTheme();
  const themeLabel = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro';
  return (
    <nav className="app-header bg-white border-b-2 border-slate-200 sticky top-0 z-20 shadow-sm">
      <div className="container mx-auto px-4">
        <div className="flex justify-between items-center h-14 xl:h-20">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/icons/mei-login-v3.png" alt="" width={48} height={48} className="w-10 h-10 xl:w-12 xl:h-12 shrink-0 rounded-xl" />
            <span className="text-lg sm:text-xl font-black text-black tracking-tighter"><span className="hidden sm:inline">Gerenciamento </span><span className="text-blue-600">Mei</span></span>
            <div id="navbar-extra-action" className="flex items-center"></div>
          </div>

          <div className="hidden xl:flex space-x-4">
            <button 
              onClick={() => setView('dashboard')}
              className={`font-black text-sm uppercase tracking-widest transition-all ${activeView === 'dashboard' ? 'text-blue-600 border-b-2 border-blue-600 pb-1' : 'text-black hover:text-blue-600'}`}
            >
              Dashboard
            </button>
            <button 
              onClick={() => setView('transactions')}
              className={`font-black text-sm uppercase tracking-widest transition-all ${activeView === 'transactions' ? 'text-blue-600 border-b-2 border-blue-600 pb-1' : 'text-black hover:text-blue-600'}`}
            >
              Lançamentos
            </button>
            <button 
              onClick={() => setView('reports')}
              className={`font-black text-sm uppercase tracking-widest transition-all ${activeView === 'reports' ? 'text-blue-600 border-b-2 border-blue-600 pb-1' : 'text-black hover:text-blue-600'}`}
            >
              Relatórios
            </button>
            <button 
              onClick={() => setView('accounts')}
              className={`font-black text-sm uppercase tracking-widest transition-all ${activeView === 'accounts' ? 'text-blue-600 border-b-2 border-blue-600 pb-1' : 'text-black hover:text-blue-600'}`}
            >
              Contas
            </button>
            <button 
              onClick={() => setView('settings')}
              className={`font-black text-sm uppercase tracking-widest transition-all ${activeView === 'settings' ? 'text-blue-600 border-b-2 border-blue-600 pb-1' : 'text-black hover:text-blue-600'}`}
            >
              Configurações
            </button>
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <button
              onClick={toggle}
              aria-label={themeLabel} className="icon-button text-black hover:text-blue-600 transition-all hover:scale-110"
              title={themeLabel}
            >
              <i aria-hidden="true" className={`fas ${theme === 'dark' ? 'fa-sun' : 'fa-moon'} text-xl`}></i>
            </button>
            <button 
              onClick={onOpenNotes}
              aria-label="Anotações" className="icon-button text-black hover:text-blue-600 transition-all hover:scale-110"
              title="Anotações"
            >
              <i aria-hidden="true" className="fas fa-sticky-note text-xl"></i>
            </button>
            <button 
              onClick={onLogout}
              aria-label="Sair do sistema" className="icon-button text-black hover:text-red-700 transition-all hover:scale-110"
              title="Sair do sistema"
            >
              <i aria-hidden="true" className="fas fa-sign-out-alt text-xl"></i>
            </button>
          </div>
        </div>
        {children}
      </div>
    </nav>
  );
};

export default Navbar;
