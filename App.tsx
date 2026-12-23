
import React, { useState, useEffect, useMemo } from 'react';
import { User, Transaction, Account, TransactionType, Company } from './types';
import { CATEGORIES as DEFAULT_CATEGORIES } from './constants';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import TransactionList from './components/TransactionList';
import AccountManager from './components/AccountManager';
import Navbar from './components/Navbar';
import AddTransactionModal from './components/AddTransactionModal';
import MeiReport from './components/MeiReport';
import Settings from './components/Settings';
import NotesModal from './components/NotesModal';
import { localAuth } from './lib/localApi';
import { createCompanyService } from './lib/localService';
import Companies, { companyLabel } from './components/Companies';

interface Props {
  userId:string; companyId:string; companies:Company[];
  view:'dashboard'|'transactions'|'accounts'|'reports'|'settings'; setView:(v:Props['view'])=>void;
  onSelectCompany:(id:string)=>void; onCompanyCreated:(c:Company)=>void; onCompanySaved:(u:User)=>void;
}
const App: React.FC<Props> = ({userId,companyId,companies,view,setView,onSelectCompany,onCompanyCreated,onCompanySaved}) => {
  const localService = useMemo(()=>createCompanyService(companyId),[companyId]);
  const [user, setUser] = useState<User | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);
  
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<{ INCOME: string[], EXPENSE: string[] }>(DEFAULT_CATEGORIES);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState<Transaction | null>(null);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let disposed=false;
    Promise.all([localService.getUser(userId),localService.getAccounts(userId),localService.getTransactions(userId),localService.getNotes(userId)])
      .then(([profile,accs,txs,note])=>{
        if(disposed)return;
        setUser(profile);setCategories(profile.categories || DEFAULT_CATEGORIES);
        setAccounts(accs);setTransactions(txs);setNotes(note);
      }).catch(e=>{if(!disposed)setErrorState(e.message);})
      .finally(()=>{if(!disposed)setLoading(false);});
    return ()=>{disposed=true;};
  },[localService,userId]);

  // Monitor Data (Transactions & Accounts)
  useEffect(() => {
    if (!user) {
      setTransactions([]);
      setAccounts([]);
      return;
    }

    const unsubTxs = localService.subscribeToTransactions(user.id, (txs) => {
      setTransactions(txs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
    });

    const unsubAccs = localService.subscribeToAccounts(user.id, (accs) => {
      setAccounts(accs);
    });

    return () => {
      unsubTxs();
      unsubAccs();
    };
  }, [user]);

  const handleLogin = () => {
    // Login is handled by onAuthStateChange, this just satisfies the prop
  };

  const handleLogout = async () => {
    try {
      await localAuth.auth.signOut();
      setUser(null);
    } catch (err) {
      console.error("Erro ao sair:", err);
    }
  };

  const updateUserSettings = async (updatedUser: User) => {
    // Garantir que as categorias atuais estejam no objeto se não estiverem presentes
    const finalUser = {
      ...updatedUser,
      categories: updatedUser.categories || categories
    };
    
    await localService.saveUser(finalUser);
    setUser(finalUser);
    onCompanySaved(finalUser);
  };

  const handleSetCategories = async (newCategories: any) => {
    if(!user)return;
    const resolved = typeof newCategories === 'function' ? newCategories(categories) : newCategories;
    try {
      const updatedUser = {...user,categories:resolved};
      await localService.saveUser(updatedUser);setCategories(resolved);setUser(updatedUser);
    }catch(e:any){alert('Não foi possível salvar as categorias: '+e.message);}
  };

  const addTransaction = async (newTx: Omit<Transaction, 'id'>) => {
    try {
      if (!user) return;
      const id = crypto.randomUUID();
      const tx = { ...newTx, id, userId: user.id } as Transaction;
      
      await localService.saveTransaction(tx);
      
      setIsAddModalOpen(false);
    } catch (error: any) {
      console.error("Erro ao adicionar lançamento:", error);
      alert("Erro ao salvar o lançamento: " + error.message);
    }
  };

  const updateTransaction = async (updatedTx: Transaction) => {
    try {
      if (!user) return;
      const oldTx = transactions.find(t => t.id === updatedTx.id);
      if (!oldTx) return;

      const finalTx = { ...oldTx, ...updatedTx } as Transaction;

      await localService.saveTransaction(finalTx);

      setTransactionToEdit(null);
    } catch (error: any) {
      console.error("Erro ao atualizar lançamento:", error);
      alert("Erro ao atualizar o lançamento: " + error.message);
    }
  };

  const deleteTransaction = async (id: string) => {
    if (!user) return;
    const tx = transactions.find(t => t.id === id);
    if (!tx) return;

    const confirmed = window.confirm("Tem certeza que deseja excluir este lançamento?");
    if (!confirmed) return;

    try {
      await localService.deleteTransaction(id);
      
      setTransactions(prev => prev.filter(t => t.id !== id));
      
    } catch (error: any) {
      console.error("Erro ao excluir lançamento:", error);
      alert("Erro ao excluir o lançamento: " + error.message);
    }
  };

  const updateAccount = async (updatedAcc: Account) => {
    try {
      await localService.saveAccount(updatedAcc);
    } catch (error: any) {
      console.error("Erro ao atualizar conta:", error);
      alert("Erro ao atualizar a conta: " + error.message);
    }
  };

  const addAccount = async (newAcc: Omit<Account, 'id' | 'userId'>) => {
    if (!user) return;
    try {
      const accToSave: Account = {
        ...newAcc,
        id: Date.now().toString(),
        userId: user.id
      };
      await localService.saveAccount(accToSave);
    } catch (error: any) {
      console.error("Erro ao adicionar conta:", error);
      alert("Erro ao adicionar a conta: " + error.message);
    }
  };

  const saveNotes = async (newNotes: string) => {
    setNotes(newNotes);
    if (user) {
      try {
        await localService.saveNotes(user.id, newNotes);
      } catch (error: any) {
        console.error("Erro ao salvar anotações:", error);
        alert("Erro ao salvar anotações: " + error.message);
      }
    }
  };

  const importTransactions = async (
    newTxs: Omit<Transaction, 'id' | 'userId'>[],
    progressCallback?: (processed: number, total: number) => void
  ) => {
    if (!user) return;
    
    try {
      let newCount = 0;
      let skippedCount = 0;

      for (let index = 0; index < newTxs.length; index++) {
        const tx = newTxs[index];

        // ID determinístico baseado no conteúdo: evita duplicatas ao reimportar o mesmo CSV
        const deterministicId = `${user.id}_${tx.date}_${tx.accountId}_${tx.type}_${tx.amount}_${tx.description}`
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '');

        const alreadyExists = transactions.some(t => t.id === deterministicId);
        if (alreadyExists) {
          skippedCount++;
        } else {
          const txToSave = { ...tx, id: deterministicId, userId: user.id };
          await localService.saveTransaction(txToSave);
          newCount++;


        }

        if (progressCallback) {
          progressCallback(index + 1, newTxs.length);
        }
      }

      if (skippedCount > 0) {
        alert(`Importação concluída!\n✅ ${newCount} lançamento(s) novo(s) importado(s).\n⏭️ ${skippedCount} lançamento(s) ignorado(s) por já existirem no banco.`);
      } else {
        alert(`Foram importados ${newCount} lançamentos com sucesso e os saldos das contas foram ajustados!`);
      }
    } catch (error: any) {
      console.error("Erro ao importar lançamentos:", error);
      alert("Houve um erro ao salvar alguns lançamentos: " + error.message);
    }
  };

  const resetUserData = async () => {
    if (!user) return;

    const confirmed = window.confirm(`Tem certeza que deseja zerar as contas e lançamentos de ${user.meiName}? As outras empresas não serão alteradas.`);
    if (!confirmed) return;

    try {
      await localService.deleteTransactionsByUser(user.id);
      await localService.deleteAccountsByUser(user.id);
      setTransactions([]);
      setAccounts([]);
      alert('Dados zerados com sucesso.');
    } catch (error: any) {
      console.error('Erro ao zerar dados do usuário:', error);
      alert('Não foi possível zerar seus dados. Tente novamente mais tarde.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-white font-black uppercase tracking-widest text-xs">Carregando...</p>
        </div>
      </div>
    );
  }

  if (errorState) {
    return (
      <div className="app-theme min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <div className="bg-white rounded-[2.5rem] p-10 max-w-md w-full shadow-2xl text-center">
          <i aria-hidden="true" className="fas fa-exclamation-triangle text-rose-500 text-6xl mb-6"></i>
          <h2 className="text-2xl font-black text-black mb-4 uppercase">Ops! Algo deu errado</h2>
          <p className="text-slate-600 mb-8 font-bold">{errorState}</p>
          <button 
            onClick={() => window.location.reload()}
            className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-blue-700 transition-all"
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="app-theme min-h-screen bg-slate-50 flex flex-col">
      <Navbar 
        activeView={view} 
        setView={setView} 
        onLogout={handleLogout} 
        userName={user.meiName}
        onOpenNotes={() => setIsNotesModalOpen(true)}
      >
        <div className="flex gap-2 items-center pb-2 xl:pb-3 no-print">
          <label htmlFor="active-company" className="hidden sm:block shrink-0 text-xs font-bold text-slate-600">Empresa selecionada</label>
          <button className="order-last shrink-0 min-h-11 px-2 text-blue-700 font-bold text-sm" onClick={()=>setView('settings')} aria-label="Minhas empresas"><span className="sm:hidden">Empresas</span><span className="hidden sm:inline">Minhas empresas</span></button>
            <select id="active-company" aria-label="Empresa selecionada" value={companyId} onChange={e=>onSelectCompany(e.target.value)} className="block flex-1 w-full min-w-0 h-11 border border-slate-300 rounded-xl px-3 text-sm text-slate-900 bg-slate-50">
              {companies.map(c=><option key={c.id} value={c.id}>{companyLabel(c)}</option>)}
            </select>
        </div>
      </Navbar>

      <main className="app-content flex-grow container mx-auto px-3 sm:px-4 py-5 sm:py-8">
        {view === 'dashboard' && (
          <Dashboard transactions={transactions} accounts={accounts} user={user} />
        )}
        {view === 'transactions' && (
          <TransactionList 
            transactions={transactions} 
            accounts={accounts}
            onDelete={deleteTransaction} 
            onEdit={(tx) => setTransactionToEdit(tx)}
          />
        )}
        {view === 'accounts' && (
          <AccountManager 
            accounts={accounts} 
            onUpdateAccount={updateAccount} 
            onAddAccount={addAccount}
          />
        )}
        {view === 'reports' && (
          <MeiReport transactions={transactions} categories={categories} user={user} />
        )}
        {view === 'settings' && (
          <div className="space-y-6"><Companies companies={companies} selectedId={companyId} onSelect={onSelectCompany} onCreated={onCompanyCreated}/><Settings 
            user={user} 
            onUpdate={updateUserSettings} 
            categories={categories} 
            setCategories={handleSetCategories} 
            transactions={transactions}
            accounts={accounts}
            onImportTransactions={importTransactions}
            onResetData={resetUserData}
          /></div>
        )}
      </main>

      <button 
        onClick={() => setIsAddModalOpen(true)}
        aria-label="Novo lançamento" className="add-transaction fixed right-4 xl:right-8 w-14 h-14 bg-blue-600 text-white rounded-full shadow-lg flex items-center justify-center text-2xl hover:bg-blue-700 transition-all z-40"
      >
        <i aria-hidden="true" className="fas fa-plus"></i>
      </button>

      {isAddModalOpen && (
        <AddTransactionModal 
          onClose={() => setIsAddModalOpen(false)}
          onSubmit={addTransaction}
          accounts={accounts}
          categories={categories}
        />
      )}

      {transactionToEdit && (
        <AddTransactionModal 
          initialData={transactionToEdit}
          onClose={() => setTransactionToEdit(null)}
          onSubmit={updateTransaction}
          accounts={accounts}
          categories={categories}
        />
      )}

      {isNotesModalOpen && (
        <NotesModal 
          onClose={() => setIsNotesModalOpen(false)}
          notes={notes}
          onSave={saveNotes}
        />
      )}

      <div aria-label="Navegação principal" className="mobile-nav no-print xl:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around items-center py-2 px-1 z-30 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
        <button onClick={() => setView('dashboard')} className={`flex flex-col items-center flex-1 py-1 ${view === 'dashboard' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i aria-hidden="true" className="fas fa-home text-xl"></i>
          <span className="text-[11px] mt-0.5 font-bold">Início</span>
        </button>
        <button onClick={() => setView('transactions')} className={`flex flex-col items-center flex-1 py-1 ${view === 'transactions' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i aria-hidden="true" className="fas fa-exchange-alt text-xl"></i>
          <span className="text-[11px] mt-0.5 font-bold">Extrato</span>
        </button>
        <button onClick={() => setView('reports')} className={`flex flex-col items-center flex-1 py-1 ${view === 'reports' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i aria-hidden="true" className="fas fa-file-invoice-dollar text-xl"></i>
          <span className="text-[11px] mt-0.5 font-bold">Relatórios</span>
        </button>
        <button onClick={() => setView('accounts')} className={`flex flex-col items-center flex-1 py-1 ${view === 'accounts' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i aria-hidden="true" className="fas fa-wallet text-xl"></i>
          <span className="text-[11px] mt-0.5 font-bold">Contas</span>
        </button>
        <button onClick={() => setView('settings')} className={`flex flex-col items-center flex-1 py-1 ${view === 'settings' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i aria-hidden="true" className="fas fa-cog text-xl"></i>
          <span className="text-[11px] mt-0.5 font-bold">Ajustes</span>
        </button>
      </div>
    </div>
  );
};
export default App;

