
import React, { useState } from 'react';
import { supabase } from '../lib/supabase';

interface LoginProps {
  onLogin: () => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (isSignUp) {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name },
          },
        });
        if (signUpError) throw signUpError;
        alert('Conta criada! Verifique seu email para confirmar o cadastro.');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        onLogin();
      }
    } catch (err: any) {
      console.error(err);
      const msg = err.message || 'Ocorreu um erro.';
      if (msg.includes('Invalid login')) {
        setError('Email ou senha inválidos.');
      } else if (msg.includes('already registered')) {
        setError('Este email já está cadastrado.');
      } else if (msg.includes('Password should')) {
        setError('A senha deve ter pelo menos 6 caracteres.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4 relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/20 rounded-full blur-[120px]"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-emerald-600/20 rounded-full blur-[120px]"></div>

      <div className="w-full max-w-md z-10">
        <div className="text-center mb-10">
          <div className="relative inline-flex items-center justify-center w-24 h-24 bg-gradient-to-br from-blue-600 to-blue-800 rounded-3xl shadow-2xl shadow-blue-500/40 mb-6">
            <i className="fas fa-store text-white text-3xl absolute -top-1 -right-1 bg-emerald-500 p-2 rounded-lg shadow-lg"></i>
            <i className="fas fa-user-tie text-white text-5xl"></i>
          </div>
          <h1 className="text-4xl font-black text-white tracking-tight">Gerenciamento <span className="text-blue-500">Mei</span></h1>
          <p className="text-slate-300 mt-2 font-bold uppercase tracking-widest text-xs">Portal do Empreendedor</p>
        </div>

        <div className="bg-white rounded-[2.5rem] p-10 shadow-2xl border-b-8 border-blue-600">
          <h2 className="text-3xl font-black text-black mb-8 text-center uppercase tracking-tighter">
            {isSignUp ? 'Criar Conta' : 'Entrar no Painel'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-5">
            {isSignUp && (
              <div>
                <label className="block text-xs font-black uppercase text-slate-500 mb-1 tracking-widest">Nome</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none font-bold text-sm"
                  placeholder="Seu nome"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-black uppercase text-slate-500 mb-1 tracking-widest">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none font-bold text-sm"
                placeholder="seu@email.com"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase text-slate-500 mb-1 tracking-widest">Senha</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-blue-500 focus:outline-none font-bold text-sm"
                placeholder="Mínimo 6 caracteres"
              />
            </div>

            {error && (
              <p className="text-rose-600 text-[10px] font-black uppercase text-center bg-rose-50 p-3 rounded-xl border border-rose-100">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black shadow-xl transition-all hover:scale-[1.02] active:scale-[0.98] uppercase tracking-widest text-sm disabled:opacity-50"
            >
              {loading ? 'CARREGANDO...' : isSignUp ? 'CRIAR CONTA' : 'ENTRAR'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              onClick={() => { setIsSignUp(!isSignUp); setError(null); }}
              className="text-blue-600 text-xs font-black uppercase tracking-widest hover:underline"
            >
              {isSignUp ? 'Já tem conta? Entrar' : 'Não tem conta? Criar uma'}
            </button>
          </div>

          <div className="mt-6 flex justify-center">
            <div className="h-1 w-12 bg-slate-200 rounded-full"></div>
          </div>
          
          <p className="mt-4 text-center text-slate-400 text-[10px] font-black uppercase tracking-widest">
            Acesso Seguro via Supabase
          </p>
        </div>

        <p className="text-center text-slate-400 text-sm mt-10 font-bold">
          &copy; 2024 Gerenciamento Mei Digital. <br/>
          <span className="text-blue-500/60 uppercase text-[10px] tracking-widest font-black">Organização & Crescimento</span>
        </p>
      </div>
    </div>
  );
};

export default Login;
