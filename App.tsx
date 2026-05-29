
import React, { useState, useEffect } from 'react';
import { User, Transaction, Account, TransactionType } from './types';
import { CATEGORIES as DEFAULT_CATEGORIES, INITIAL_ACCOUNTS, INITIAL_TRANSACTIONS } from './constants';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import TransactionList from './components/TransactionList';
import AccountManager from './components/AccountManager';
import Navbar from './components/Navbar';
import AddTransactionModal from './components/AddTransactionModal';
import MeiReport from './components/MeiReport';
import Settings from './components/Settings';
import NotesModal from './components/NotesModal';
import { supabase } from './lib/supabase';
import { supabaseService } from './lib/supabaseService';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<'dashboard' | 'transactions' | 'accounts' | 'reports' | 'settings'>('dashboard');
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);
  
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<{ INCOME: string[], EXPENSE: string[] }>(DEFAULT_CATEGORIES);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState<Transaction | null>(null);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [notes, setNotes] = useState('');

  // Monitor Auth State
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        loadProfile(session.user.id);
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadProfile(session.user.id);
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadProfile = async (userId: string) => {
    setLoading(true);
    try {
      let profile = await supabaseService.getUser(userId);

      if (!profile) {
        console.log("No profile found, creating one for:", userId);
        const { data: authUser } = await supabase.auth.getUser();
        profile = {
          id: userId,
          name: authUser?.user?.user_metadata?.name || 'Empreendedor',
          email: authUser?.user?.email || '',
          meiName: 'Minha MEI Digital',
          cnpj: '00.000.000/0001-00'
        };
        await supabaseService.saveUser(profile);

        for (const acc of INITIAL_ACCOUNTS) {
          const uniqueAccId = `${userId}_${acc.id}`;
          await supabaseService.saveAccount({ ...acc, id: uniqueAccId, userId });

          const txsForAcc = INITIAL_TRANSACTIONS.filter(tx => tx.accountId === acc.id);
          for (const tx of txsForAcc) {
            const uniqueTxId = Math.random().toString(36).substr(2, 9);
            await supabaseService.saveTransaction({ ...tx, id: uniqueTxId, accountId: uniqueAccId, userId });
          }
        }
      }

      setUser(profile);
      if (profile.categories) {
        setCategories(profile.categories);
      }
    } catch (err: any) {
      console.error("Erro ao carregar perfil:", err);
      let errorMessage = err.message;
      try {
        const parsed = JSON.parse(err.message);
        if (parsed.error) errorMessage = parsed.error;
      } catch (e) {
        // Not JSON
      }
      setErrorState(`Erro: ${errorMessage}`);
    } finally {
      setLoading(false);
    }
  };

  // Monitor Data (Transactions & Accounts)
  useEffect(() => {
    if (!user) {
      setTransactions([]);
      setAccounts([]);
      return;
    }

    const unsubTxs = supabaseService.subscribeToTransactions(user.id, (txs) => {
      setTransactions(txs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
    });

    const unsubAccs = supabaseService.subscribeToAccounts(user.id, (accs) => {
      setAccounts(accs);
    });

    return () => {
      unsubTxs();
      unsubAccs();
    };
  }, [user]);

  // Load notes from Supabase
  useEffect(() => {
    if (!user) {
      setNotes('');
      return;
    }
    supabaseService.getNotes(user.id).then(setNotes).catch((err) => {
      console.error("Erro ao carregar anotações:", err);
    });
  }, [user]);

  const handleLogin = () => {
    // Login is handled by onAuthStateChange, this just satisfies the prop
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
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
    
    setUser(finalUser);
    await supabaseService.saveUser(finalUser);
  };

  const handleSetCategories = async (newCategories: any) => {
    setCategories(prev => {
      const resolved = typeof newCategories === 'function' ? newCategories(prev) : newCategories;
      
      // Persistir no Firestore após resolver as categorias
      if (user) {
        const updatedUser = { 
          ...user, 
          categories: resolved 
        };
        
        supabaseService.saveUser(updatedUser).then(() => {
          setUser(updatedUser);
        }).catch(err => {
          console.error("Erro ao salvar categorias:", err);
        });
      }
      
      return resolved;
    });
  };

  const addTransaction = async (newTx: Omit<Transaction, 'id'>) => {
    try {
      if (!user) return;
      const id = Math.random().toString(36).substr(2, 9);
      const tx = { ...newTx, id, userId: user.id } as Transaction;
      
      await supabaseService.saveTransaction(tx);
      
      // Update account balance
      const acc = accounts.find(a => a.id === tx.accountId);
      if (acc) {
        const change = tx.type === TransactionType.INCOME ? tx.amount : -tx.amount;
        await supabaseService.saveAccount({ ...acc, balance: acc.balance + change });
      }
      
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

      await supabaseService.saveTransaction(finalTx);

      // Handle balance changes if account or amount changed
      if (oldTx.accountId === finalTx.accountId) {
        const acc = accounts.find(a => a.id === finalTx.accountId);
        if (acc) {
          const oldChange = oldTx.type === TransactionType.INCOME ? oldTx.amount : -oldTx.amount;
          const newChange = finalTx.type === TransactionType.INCOME ? finalTx.amount : -finalTx.amount;
          const netChange = newChange - oldChange;
          await supabaseService.saveAccount({ ...acc, balance: acc.balance + netChange });
        }
      } else {
        // Different accounts
        const oldAcc = accounts.find(a => a.id === oldTx.accountId);
        if (oldAcc) {
          const revertChange = oldTx.type === TransactionType.INCOME ? -oldTx.amount : oldTx.amount;
          await supabaseService.saveAccount({ ...oldAcc, balance: oldAcc.balance + revertChange });
        }
        const newAcc = accounts.find(a => a.id === finalTx.accountId);
        if (newAcc) {
          const applyChange = finalTx.type === TransactionType.INCOME ? finalTx.amount : -finalTx.amount;
          await supabaseService.saveAccount({ ...newAcc, balance: newAcc.balance + applyChange });
        }
      }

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
      await supabaseService.deleteTransaction(id);
      
      setTransactions(prev => prev.filter(t => t.id !== id));
      
      const acc = accounts.find(a => a.id === tx.accountId);
      if (acc) {
        const revert = tx.type === TransactionType.INCOME ? -tx.amount : tx.amount;
        await supabaseService.saveAccount({ ...acc, balance: acc.balance + revert });
      }
    } catch (error: any) {
      console.error("Erro ao excluir lançamento:", error);
      alert("Erro ao excluir o lançamento: " + error.message);
    }
  };

  const updateAccount = async (updatedAcc: Account) => {
    try {
      await supabaseService.saveAccount(updatedAcc);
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
      await supabaseService.saveAccount(accToSave);
    } catch (error: any) {
      console.error("Erro ao adicionar conta:", error);
      alert("Erro ao adicionar a conta: " + error.message);
    }
  };

  const saveNotes = async (newNotes: string) => {
    setNotes(newNotes);
    if (user) {
      try {
        await supabaseService.saveNotes(user.id, newNotes);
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
      let currentAccounts = [...accounts];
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
          await supabaseService.saveTransaction(txToSave);
          newCount++;

          const accIndex = currentAccounts.findIndex(a => a.id === tx.accountId);
          if (accIndex !== -1) {
            const acc = currentAccounts[accIndex];
            const adjust = tx.type === TransactionType.INCOME ? tx.amount : -tx.amount;
            const updatedAcc = { ...acc, balance: acc.balance + adjust };
            currentAccounts[accIndex] = updatedAcc;
            await supabaseService.saveAccount(updatedAcc);
          }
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

    const confirmed = window.confirm('Tem certeza que deseja zerar seus dados? Esta ação apagará todas as contas e lançamentos do seu usuário.');
    if (!confirmed) return;

    try {
      await supabaseService.deleteTransactionsByUser(user.id);
      await supabaseService.deleteAccountsByUser(user.id);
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
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
        <div className="bg-white rounded-[2.5rem] p-10 max-w-md w-full shadow-2xl text-center">
          <i className="fas fa-exclamation-triangle text-rose-500 text-6xl mb-6"></i>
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
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar 
        activeView={view} 
        setView={setView} 
        onLogout={handleLogout} 
        userName={user.meiName}
        onOpenNotes={() => setIsNotesModalOpen(true)}
      />

      <main className="flex-grow container mx-auto px-4 py-8 pb-24 md:pb-8">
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
          <MeiReport transactions={transactions} categories={categories} />
        )}
        {view === 'settings' && (
          <Settings 
            user={user} 
            onUpdate={updateUserSettings} 
            categories={categories} 
            setCategories={handleSetCategories} 
            transactions={transactions}
            accounts={accounts}
            onImportTransactions={importTransactions}
            onResetData={resetUserData}
          />
        )}
      </main>

      <button 
        onClick={() => setIsAddModalOpen(true)}
        className="fixed bottom-24 right-6 md:bottom-8 md:right-8 w-14 h-14 bg-blue-600 text-white rounded-full shadow-lg flex items-center justify-center text-2xl hover:bg-blue-700 transition-all z-40"
      >
        <i className="fas fa-plus"></i>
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

      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around items-center py-2 px-1 z-30 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
        <button onClick={() => setView('dashboard')} className={`flex flex-col items-center flex-1 py-1 ${view === 'dashboard' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i className="fas fa-home text-xl"></i>
          <span className="text-[9px] mt-0.5 font-bold">Início</span>
        </button>
        <button onClick={() => setView('transactions')} className={`flex flex-col items-center flex-1 py-1 ${view === 'transactions' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i className="fas fa-exchange-alt text-xl"></i>
          <span className="text-[9px] mt-0.5 font-bold">Extrato</span>
        </button>
        <button onClick={() => setView('reports')} className={`flex flex-col items-center flex-1 py-1 ${view === 'reports' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i className="fas fa-file-invoice-dollar text-xl"></i>
          <span className="text-[9px] mt-0.5 font-bold">Relatórios</span>
        </button>
        <button onClick={() => setView('accounts')} className={`flex flex-col items-center flex-1 py-1 ${view === 'accounts' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i className="fas fa-wallet text-xl"></i>
          <span className="text-[9px] mt-0.5 font-bold">Contas</span>
        </button>
        <button onClick={() => setView('settings')} className={`flex flex-col items-center flex-1 py-1 ${view === 'settings' ? 'text-blue-600' : 'text-slate-500'}`}>
          <i className="fas fa-cog text-xl"></i>
          <span className="text-[9px] mt-0.5 font-bold">Ajustes</span>
        </button>
      </div>
    </div>
  );
};
export default App;

