import { supabase, handleSupabaseError } from './supabase';
import { User, Transaction, Account } from '../types';
import { RealtimeChannel } from '@supabase/supabase-js';

export const supabaseService = {
  // =====================
  // User Profile
  // =====================
  async getUser(userId: string): Promise<User | null> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null; // Not found
        handleSupabaseError(error, `getUser(${userId})`);
      }

      return data ? {
        id: data.id,
        name: data.name,
        email: data.email,
        meiName: data.mei_name,
        cnpj: data.cnpj,
        razaoSocial: data.razao_social,
        endereco: data.endereco,
        meiLimit: data.mei_limit,
        categories: data.categories,
      } : null;
    } catch (error) {
      handleSupabaseError(error, `getUser(${userId})`);
      return null;
    }
  },

  async saveUser(user: User): Promise<void> {
    try {
      const { error } = await supabase
        .from('users')
        .upsert({
          id: user.id,
          name: user.name,
          email: user.email,
          mei_name: user.meiName,
          cnpj: user.cnpj,
          razao_social: user.razaoSocial,
          endereco: user.endereco,
          mei_limit: user.meiLimit,
          categories: user.categories,
        }, { onConflict: 'id' });

      if (error) handleSupabaseError(error, `saveUser(${user.id})`);
    } catch (error) {
      handleSupabaseError(error, `saveUser(${user.id})`);
    }
  },

  // =====================
  // Accounts
  // =====================
  async getAccounts(userId: string): Promise<Account[]> {
    try {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('user_id', userId);

      if (error) handleSupabaseError(error, 'getAccounts');

      return (data || []).map(row => ({
        id: row.id,
        userId: row.user_id,
        name: row.name,
        balance: row.balance,
        color: row.color,
        type: row.type,
      }));
    } catch (error) {
      handleSupabaseError(error, 'getAccounts');
      return [];
    }
  },

  async saveAccount(account: Account): Promise<void> {
    try {
      const { error } = await supabase
        .from('accounts')
        .upsert({
          id: account.id,
          user_id: account.userId,
          name: account.name,
          balance: account.balance,
          color: account.color,
          type: account.type,
        }, { onConflict: 'id' });

      if (error) handleSupabaseError(error, `saveAccount(${account.id})`);
    } catch (error) {
      handleSupabaseError(error, `saveAccount(${account.id})`);
    }
  },

  async deleteAccount(accountId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('accounts')
        .delete()
        .eq('id', accountId);

      if (error) handleSupabaseError(error, `deleteAccount(${accountId})`);
    } catch (error) {
      handleSupabaseError(error, `deleteAccount(${accountId})`);
    }
  },

  async deleteAccountsByUser(userId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('accounts')
        .delete()
        .eq('user_id', userId);

      if (error) handleSupabaseError(error, `deleteAccountsByUser(${userId})`);
    } catch (error) {
      handleSupabaseError(error, `deleteAccountsByUser(${userId})`);
    }
  },

  async deleteTransactionsByUser(userId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('user_id', userId);

      if (error) handleSupabaseError(error, `deleteTransactionsByUser(${userId})`);
    } catch (error) {
      handleSupabaseError(error, `deleteTransactionsByUser(${userId})`);
    }
  },

  // =====================
  // Notes
  // =====================
  async getNotes(userId: string): Promise<string> {
    try {
      const { data, error } = await supabase
        .from('notes')
        .select('content')
        .eq('user_id', userId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return '';
        console.error('Erro ao buscar anotações:', error.message);
        return '';
      }

      return data?.content || '';
    } catch (error) {
      console.error('Erro ao buscar anotações:', error);
      return '';
    }
  },

  async saveNotes(userId: string, content: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('notes')
        .upsert({
          user_id: userId,
          content: content,
        }, { onConflict: 'user_id' });

      if (error) {
        console.error('Erro ao salvar anotações:', error.message);
      }
    } catch (error) {
      console.error('Erro ao salvar anotações:', error);
    }
  },

  // =====================
  // Transactions
  // =====================
  async getTransactions(userId: string): Promise<Transaction[]> {
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('user_id', userId);

      if (error) handleSupabaseError(error, 'getTransactions');

      return (data || []).map(row => ({
        id: row.id,
        userId: row.user_id,
        accountId: row.account_id,
        date: row.date,
        description: row.description,
        amount: row.amount,
        type: row.type,
        category: row.category,
        hasInvoice: row.has_invoice,
      }));
    } catch (error) {
      handleSupabaseError(error, 'getTransactions');
      return [];
    }
  },

  async saveTransaction(transaction: Transaction): Promise<void> {
    try {
      const { error } = await supabase
        .from('transactions')
        .upsert({
          id: transaction.id,
          user_id: transaction.userId,
          account_id: transaction.accountId,
          date: transaction.date,
          description: transaction.description,
          amount: transaction.amount,
          type: transaction.type,
          category: transaction.category,
          has_invoice: transaction.hasInvoice,
        }, { onConflict: 'id' });

      if (error) handleSupabaseError(error, `saveTransaction(${transaction.id})`);
    } catch (error) {
      handleSupabaseError(error, `saveTransaction(${transaction.id})`);
    }
  },

  async deleteTransaction(transactionId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('id', transactionId);

      if (error) handleSupabaseError(error, `deleteTransaction(${transactionId})`);
    } catch (error) {
      handleSupabaseError(error, `deleteTransaction(${transactionId})`);
    }
  },

  // =====================
  // Real-time Subscriptions
  // =====================
  subscribeToTransactions(userId: string, callback: (txs: Transaction[]) => void): () => void {
    let channel: RealtimeChannel;

    const fetchData = async () => {
      const txs = await supabaseService.getTransactions(userId);
      callback(txs);
    };

    channel = supabase
      .channel(`transactions:${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'transactions',
        filter: `user_id=eq.${userId}`,
      }, () => {
        fetchData();
      })
      .subscribe();

    // Initial fetch
    fetchData();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  },

  subscribeToAccounts(userId: string, callback: (accs: Account[]) => void): () => void {
    let channel: RealtimeChannel;

    const fetchData = async () => {
      const accs = await supabaseService.getAccounts(userId);
      callback(accs);
    };

    channel = supabase
      .channel(`accounts:${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'accounts',
        filter: `user_id=eq.${userId}`,
      }, () => {
        fetchData();
      })
      .subscribe();

    // Initial fetch
    fetchData();

    return () => {
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  },
};
