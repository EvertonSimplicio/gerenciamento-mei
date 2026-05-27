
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
  const [showPassword, setShowPassword] = useState(false);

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
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 25%, #6B8DD6 50%, #8E37D7 75%, #667eea 100%)' }}>
      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          33% { transform: translateY(-15px) rotate(5deg); }
          66% { transform: translateY(10px) rotate(-3deg); }
        }
        @keyframes float-delay {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          33% { transform: translateY(12px) rotate(-4deg); }
          66% { transform: translateY(-18px) rotate(6deg); }
        }
        @keyframes pulse-glow {
          0%, 100% { box-shadow: 0 0 20px rgba(236, 72, 153, 0.4); }
          50% { box-shadow: 0 0 40px rgba(236, 72, 153, 0.7), 0 0 60px rgba(139, 92, 246, 0.3); }
        }
        @keyframes shimmer {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
        @keyframes gradient-border {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(30px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-fade-in-up {
          animation: fade-in-up 0.6s ease-out forwards;
        }
        .animate-float {
          animation: float 6s ease-in-out infinite;
        }
        .animate-float-delay {
          animation: float-delay 7s ease-in-out infinite;
        }
        .animate-pulse-glow {
          animation: pulse-glow 2s ease-in-out infinite;
        }
        .gradient-border-bg {
          background: linear-gradient(135deg, #ec4899, #8b5cf6, #3b82f6, #10b981, #ec4899);
          background-size: 300% 300%;
          animation: gradient-border 4s ease infinite;
        }
        .btn-gradient {
          background: linear-gradient(135deg, #8b5cf6, #3b82f6, #8b5cf6);
          background-size: 200% 200%;
          transition: all 0.3s ease;
        }
        .btn-gradient:hover {
          background-position: 100% 0;
          box-shadow: 0 10px 40px rgba(139, 92, 246, 0.5);
          transform: translateY(-2px);
        }
        .btn-gradient:active {
          transform: translateY(0) scale(0.98);
        }
        .input-focus-color:focus {
          border-color: #8b5cf6;
          box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.15);
        }
        .shimmer-btn {
          position: relative;
          overflow: hidden;
        }
        .shimmer-btn::after {
          content: '';
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
          transition: left 0.5s ease;
        }
        .shimmer-btn:hover::after {
          left: 100%;
        }
      `}</style>

      <div className="absolute top-[-5%] left-[-5%] w-72 h-72 bg-pink-500/30 rounded-full blur-[100px] animate-float"></div>
      <div className="absolute bottom-[-10%] right-[-5%] w-80 h-80 bg-cyan-400/30 rounded-full blur-[100px] animate-float-delay"></div>
      <div className="absolute top-[40%] right-[10%] w-48 h-48 bg-yellow-400/20 rounded-full blur-[80px] animate-float"></div>
      <div className="absolute bottom-[20%] left-[5%] w-56 h-56 bg-emerald-400/20 rounded-full blur-[90px] animate-float-delay"></div>

      <div className="absolute top-16 left-16 w-4 h-4 bg-pink-400 rounded-full opacity-60 animate-float"></div>
      <div className="absolute top-32 right-20 w-3 h-3 bg-yellow-300 rounded-full opacity-70 animate-float-delay"></div>
      <div className="absolute bottom-24 left-24 w-5 h-5 bg-cyan-300 rounded-full opacity-50 animate-float"></div>
      <div className="absolute bottom-40 right-16 w-3 h-3 bg-purple-300 rounded-full opacity-60 animate-float-delay"></div>
      <div className="absolute top-[60%] left-[15%] w-2 h-2 bg-white rounded-full opacity-40 animate-float"></div>

      <div className="w-full max-w-md z-10 animate-fade-in-up">
        <div className="text-center mb-8">
          <div className="relative inline-flex items-center justify-center w-28 h-28 rounded-3xl shadow-2xl mb-6 animate-pulse-glow" style={{ background: 'linear-gradient(135deg, #ec4899, #8b5cf6, #3b82f6)' }}>
            <div className="absolute -top-1 -right-1 bg-emerald-500 p-2.5 rounded-xl shadow-lg animate-float">
              <i className="fas fa-store text-white text-lg"></i>
            </div>
            <i className="fas fa-user-tie text-white text-5xl"></i>
          </div>
          <h1 className="text-4xl font-black text-white tracking-tight drop-shadow-lg">
            Gerenciamento{' '}
            <span style={{ background: 'linear-gradient(135deg, #fbbf24, #f59e0b, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Mei
            </span>
          </h1>
          <p className="text-white/70 mt-2 font-bold uppercase tracking-[0.25em] text-[11px]">Portal do Empreendedor</p>
        </div>

        <div className="rounded-[2.5rem] p-1 animate-fade-in-up" style={{ animationDelay: '0.15s' }}>
          <div className="bg-white/95 backdrop-blur-xl rounded-[2.25rem] p-10 shadow-2xl">
            <div className="gradient-border-bg rounded-2xl p-[2px] mb-8">
              <div className="bg-white rounded-2xl px-6 py-4">
                <h2 className="text-2xl font-black text-center uppercase tracking-tight" style={{ background: 'linear-gradient(135deg, #8b5cf6, #3b82f6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  {isSignUp ? 'Criar Conta' : 'Entrar no Painel'}
                </h2>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {isSignUp && (
                <div className="animate-fade-in-up">
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Nome</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300">
                      <i className="fas fa-user text-sm"></i>
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-100 input-focus-color focus:outline-none font-bold text-sm bg-slate-50/50 transition-all"
                      placeholder="Seu nome completo"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Email</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300">
                    <i className="fas fa-envelope text-sm"></i>
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-100 input-focus-color focus:outline-none font-bold text-sm bg-slate-50/50 transition-all"
                    placeholder="seu@email.com"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Senha</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300">
                    <i className="fas fa-lock text-sm"></i>
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    className="w-full pl-11 pr-12 py-3.5 rounded-xl border-2 border-slate-100 input-focus-color focus:outline-none font-bold text-sm bg-slate-50/50 transition-all"
                    placeholder="Mínimo 6 caracteres"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-500 transition-colors"
                  >
                    <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-sm`}></i>
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-100 rounded-xl p-3 text-center">
                  <p className="text-rose-600 text-[11px] font-black uppercase">
                    <i className="fas fa-exclamation-circle mr-1"></i>
                    {error}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 btn-gradient shimmer-btn text-white rounded-2xl font-black shadow-xl uppercase tracking-[0.15em] text-sm disabled:opacity-50 transition-all"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <i className="fas fa-circle-notch animate-spin"></i>
                    CARREGANDO...
                  </span>
                ) : isSignUp ? 'CRIAR CONTA' : 'ENTRAR'}
              </button>
            </form>

            <div className="mt-6 flex justify-center">
              <div className="h-1 w-16 rounded-full" style={{ background: 'linear-gradient(90deg, #ec4899, #8b5cf6, #3b82f6)' }}></div>
            </div>

            <p className="mt-4 text-center text-slate-400 text-[10px] font-black uppercase tracking-[0.15em]">
              <i className="fas fa-shield-alt mr-1 text-emerald-500"></i>
              Acesso Seguro via Supabase
            </p>
          </div>
        </div>

        <p className="text-center text-white/50 text-xs mt-8 font-bold">
          &copy; 2025 Gerenciamento Mei Digital.
          <br />
          <span className="uppercase text-[10px] tracking-[0.2em] font-black" style={{ background: 'linear-gradient(135deg, #fbbf24, #ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Organização & Crescimento
          </span>
        </p>
      </div>
    </div>
  );
};

export default Login;
