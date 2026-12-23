import { api as request } from './localApi';
import { User, Account, Transaction } from '../types';
// Each mounted company owns an immutable client. Pending imports/requests cannot
// accidentally write into the next company selected in this or another tab.
export function createCompanyService(companyId: string) {
const api = (path:string,method='GET',body?:unknown) => request(path,method,body,companyId);
const changes = new EventTarget();
async function write(path: string, method: string, body?: unknown) { const value = await api(path,method,body ?? {}); changes.dispatchEvent(new Event('change')); return value; }
function subscribe<T>(path: string, callback: (data:T[]) => void) {
  let disposed = false; let revision = 0;
  const refresh = async () => { const current = ++revision; try { const data = await api(path); if (!disposed && current === revision) callback(data); } catch (error) { console.error('Falha ao atualizar dados locais',error); } };
  // Junta gravações seguidas (importação) numa só leitura e só consulta com a tela visível.
  let pending = 0;
  const onChange = () => { window.clearTimeout(pending); pending = window.setTimeout(refresh,250); };
  const whenVisible = () => { if (!document.hidden) void refresh(); };
  changes.addEventListener('change',onChange); document.addEventListener('visibilitychange',whenVisible);
  const timer = window.setInterval(whenVisible,60_000); void refresh();
  return () => { disposed=true; changes.removeEventListener('change',onChange); document.removeEventListener('visibilitychange',whenVisible); window.clearTimeout(pending); window.clearInterval(timer); };
}
return {
  getUser: async (_userId:string):Promise<User> => api('/profile'),
  saveUser: async (user:User):Promise<void> => { await write('/profile','PUT',user); },
  getAccounts: async (_userId:string):Promise<Account[]> => api('/accounts'),
  saveAccount: async (value:Account):Promise<void> => { await write('/accounts','PUT',value); },
  deleteAccount: async (id:string):Promise<void> => { await write('/accounts/'+encodeURIComponent(id),'DELETE'); },
  deleteAccountsByUser: async (_userId:string):Promise<void> => { await write('/accounts','DELETE'); },
  getTransactions: async (_userId:string):Promise<Transaction[]> => api('/transactions'),
  saveTransaction: async (value:Transaction):Promise<void> => { await write('/transactions','PUT',value); },
  deleteTransaction: async (id:string):Promise<void> => { await write('/transactions/'+encodeURIComponent(id),'DELETE'); },
  deleteTransactionsByUser: async (_userId:string):Promise<void> => { await write('/transactions','DELETE'); },
  getNotes: async (_userId:string):Promise<string> => api('/notes'),
  saveNotes: async (_userId:string,content:string):Promise<void> => { await write('/notes','PUT',{content}); },
  subscribeToAccounts: (_userId:string,callback:(data:Account[])=>void) => subscribe('/accounts',callback),
  subscribeToTransactions: (_userId:string,callback:(data:Transaction[])=>void) => subscribe('/transactions',callback),
};
}
