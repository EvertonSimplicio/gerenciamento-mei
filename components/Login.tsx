
import React, { useState, useEffect } from 'react';
import { localAuth } from '../lib/localApi';

interface LoginProps {
  onLogin: () => void;
  resetToken?: string; // veio do link de nova senha
  onResetEnd?: (notice: string) => void;
  initialNotice?: string;
}

const Login: React.FC<LoginProps> = ({ onLogin, resetToken, onResetEnd, initialNotice = '' }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const isReset = !!resetToken;
  const [recovery, setRecovery] = useState(false);
  const [notice, setNotice] = useState(initialNotice);
  const [confirmation, setConfirmation] = useState('');
  const [email, setEmail] = useState(() => localStorage.getItem('mei_saved_email') || '');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  // Na nuvem, criar conta exige um código; na instalação local, não.
  const [signup, setSignup] = useState<'code' | 'closed' | undefined>();
  useEffect(() => { localAuth.auth.getSession().then(({ data }) => { setSignup(data.signup); setRecovery(data.recovery); }).catch(() => {}); }, []);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem('mei_remember') === 'true');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice('');

    try {
      if (isReset) {
        if (password !== confirmation) throw new Error('As senhas não coincidem.');
        await localAuth.auth.resetPassword(resetToken, password);
        onResetEnd?.('Senha alterada. Entre com a nova senha.');
      } else if (isForgot) {
        await localAuth.auth.forgotPassword(email);
        setNotice('Se este email tiver uma conta, o link para criar uma nova senha chega em alguns minutos. Confira também o spam.');
      } else if (isSignUp) {
        const { data, error: signUpError } = await localAuth.auth.signUp({
          email,
          password,
          code,
          options: {
            data: { name },
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) { onLogin(); } else { alert('Conta criada! Verifique seu email para confirmar o cadastro.'); }
      } else {
        const { error: signInError } = await localAuth.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        if (rememberMe) {
          localStorage.setItem('mei_saved_email', email);
          localStorage.setItem('mei_remember', 'true');
        } else {
          localStorage.removeItem('mei_saved_email');
          localStorage.removeItem('mei_remember');
        }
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
    <div className="min-h-dvh flex items-center justify-center p-4 relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #0c1929 50%, #1a2744 75%, #0f172a 100%)' }}>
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
          0%, 100% { box-shadow: 0 0 20px rgba(59, 130, 246, 0.4); }
          50% { box-shadow: 0 0 40px rgba(59, 130, 246, 0.7), 0 0 60px rgba(30, 64, 175, 0.3); }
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
          background: linear-gradient(135deg, #1e40af, #3b82f6, #0ea5e9, #2563eb, #1e40af);
          background-size: 300% 300%;
          animation: gradient-border 4s ease infinite;
        }
        .btn-gradient {
          background: linear-gradient(135deg, #1e40af, #2563eb, #1e40af);
          background-size: 200% 200%;
          transition: all 0.3s ease;
        }
        .btn-gradient:hover {
          background-position: 100% 0;
          box-shadow: 0 10px 40px rgba(37, 99, 235, 0.5);
          transform: translateY(-2px);
        }
        .btn-gradient:active {
          transform: translateY(0) scale(0.98);
        }
        .input-focus-color:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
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
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent);
          transition: left 0.5s ease;
        }
        .shimmer-btn:hover::after {
          left: 100%;
        }
      `}</style>

      <div className="absolute top-[-5%] left-[-5%] w-72 h-72 bg-blue-600/20 rounded-full blur-[100px] animate-float"></div>
      <div className="absolute bottom-[-10%] right-[-5%] w-80 h-80 bg-cyan-700/15 rounded-full blur-[100px] animate-float-delay"></div>
      <div className="absolute top-[40%] right-[10%] w-48 h-48 bg-sky-500/10 rounded-full blur-[80px] animate-float"></div>
      <div className="absolute bottom-[20%] left-[5%] w-56 h-56 bg-indigo-600/15 rounded-full blur-[90px] animate-float-delay"></div>

      <div className="absolute top-16 left-16 w-4 h-4 bg-blue-400/40 rounded-full animate-float"></div>
      <div className="absolute top-32 right-20 w-3 h-3 bg-cyan-400/50 rounded-full animate-float-delay"></div>
      <div className="absolute bottom-24 left-24 w-5 h-5 bg-sky-300/30 rounded-full animate-float"></div>
      <div className="absolute bottom-40 right-16 w-3 h-3 bg-indigo-400/40 rounded-full animate-float-delay"></div>
      <div className="absolute top-[60%] left-[15%] w-2 h-2 bg-white/20 rounded-full animate-float"></div>

      <div className="w-full max-w-md z-10 animate-fade-in-up">
        <div className="text-center mb-5 sm:mb-8">
          <div className="relative inline-flex items-center justify-center w-28 h-28 rounded-3xl shadow-2xl mb-4 sm:mb-6 animate-pulse-glow" style={{ background: 'linear-gradient(135deg, #1e3a5f, #2563eb, #0ea5e9)' }}>
            <div className="absolute -top-1 -right-1 bg-emerald-600 p-2.5 rounded-xl shadow-lg animate-float">
              <i aria-hidden="true" className="fas fa-store text-white text-lg"></i>
            </div>
            <i aria-hidden="true" className="fas fa-user-tie text-white text-5xl"></i>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight drop-shadow-lg">
            Gerenciamento{' '}
            <span style={{ background: 'linear-gradient(135deg, #38bdf8, #0ea5e9, #0284c7)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Mei
            </span>
          </h1>
          <p className="text-slate-400 mt-2 font-bold uppercase tracking-[0.25em] text-[11px]">Portal do Empreendedor</p>
        </div>

        <div className="rounded-[2.5rem] p-1 animate-fade-in-up" style={{ animationDelay: '0.15s' }}>
          <div className="bg-slate-800/90 backdrop-blur-xl rounded-[2.25rem] p-5 sm:p-10 shadow-2xl border border-slate-700/50">
            <div className="gradient-border-bg rounded-2xl p-[2px] mb-5 sm:mb-8">
              <div className="bg-slate-800 rounded-2xl px-3 py-3 sm:px-6 sm:py-4">
                <h2 className="text-xl min-[360px]:text-2xl font-black text-center uppercase tracking-tight" style={{ background: 'linear-gradient(135deg, #60a5fa, #3b82f6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  {isReset || isForgot ? 'Nova Senha' : isSignUp ? 'Criar Conta' : 'Entrar no Painel'}
                </h2>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
              {isSignUp && (
                <div className="animate-fade-in-up">
                  <label htmlFor="login-name" className="block text-[11px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Nome</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                      <i aria-hidden="true" className="fas fa-user text-sm"></i>
                    </span>
                    <input
                      id="login-name" type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-600 input-focus-color focus:outline-none font-bold text-sm bg-slate-700/50 text-white placeholder-slate-500 transition-all"
                      placeholder="Seu nome completo"
                    />
                  </div>
                </div>
              )}

              {isSignUp && signup === 'code' && (
                <div className="animate-fade-in-up">
                  <label htmlFor="login-code" className="block text-[11px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Código de cadastro</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                      <i aria-hidden="true" className="fas fa-key text-sm"></i>
                    </span>
                    <input
                      id="login-code" type="text"
                      autoComplete="off"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      required
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-600 input-focus-color focus:outline-none font-bold text-sm bg-slate-700/50 text-white placeholder-slate-500 transition-all"
                      placeholder="Código que você recebeu"
                    />
                  </div>
                </div>
              )}

              {!isReset && <div>
                <label htmlFor="login-email" className="block text-[11px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Email</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                    <i aria-hidden="true" className="fas fa-envelope text-sm"></i>
                  </span>
                  <input
                    id="login-email" autoComplete="username" type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-600 input-focus-color focus:outline-none font-bold text-sm bg-slate-700/50 text-white placeholder-slate-500 transition-all"
                    placeholder="seu@email.com"
                  />
                </div>
              </div>}

              {!isForgot && <div>
                <label htmlFor="login-password" className="block text-[11px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">{isReset ? 'Nova senha' : 'Senha'}</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                    <i aria-hidden="true" className="fas fa-lock text-sm"></i>
                  </span>
                  <input
                    id="login-password" autoComplete={isSignUp || isReset ? 'new-password' : 'current-password'} type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="w-full pl-11 pr-12 py-3.5 rounded-xl border-2 border-slate-600 input-focus-color focus:outline-none font-bold text-sm bg-slate-700/50 text-white placeholder-slate-500 transition-all"
                    placeholder="Mínimo 8 caracteres"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} className="icon-button absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <i aria-hidden="true" className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'} text-sm`}></i>
                  </button>
                </div>
              </div>}

              {isReset && (
                <div>
                  <label htmlFor="login-confirmation" className="block text-[11px] font-black uppercase text-slate-400 mb-2 tracking-[0.2em]">Repita a nova senha</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                      <i aria-hidden="true" className="fas fa-lock text-sm"></i>
                    </span>
                    <input
                      id="login-confirmation" autoComplete="new-password" type={showPassword ? 'text' : 'password'}
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                      required
                      minLength={8}
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-slate-600 input-focus-color focus:outline-none font-bold text-sm bg-slate-700/50 text-white placeholder-slate-500 transition-all"
                      placeholder="Mínimo 8 caracteres"
                    />
                  </div>
                </div>
              )}

              {!isSignUp && !isForgot && !isReset && (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="rememberMe"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-600 bg-slate-700/50 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <label htmlFor="rememberMe" className="text-slate-400 text-xs font-bold cursor-pointer select-none">
                    Lembrar meu email
                  </label>
                </div>
              )}

              {notice && (
                <div className="bg-emerald-950/50 border border-emerald-800/50 rounded-xl p-3 text-center">
                  <p role="status" className="text-emerald-300 text-xs font-bold">{notice}</p>
                </div>
              )}

              {error && (
                <div className="bg-red-950/50 border border-red-800/50 rounded-xl p-3 text-center">
                  <p role="alert" className="text-red-400 text-[11px] font-black uppercase">
                    <i aria-hidden="true" className="fas fa-exclamation-circle mr-1"></i>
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
                    <i aria-hidden="true" className="fas fa-circle-notch animate-spin"></i>
                    CARREGANDO...
                  </span>
                ) : isReset ? 'SALVAR NOVA SENHA' : isForgot ? 'ENVIAR LINK' : isSignUp ? 'CRIAR CONTA' : 'ENTRAR'}
              </button>
            </form>
            {recovery && !isSignUp && !isForgot && !isReset && <button type="button" disabled={loading} onClick={() => { setIsForgot(true); setError(null); setNotice(''); }} className="block w-full min-h-11 mt-2 text-blue-300 font-bold text-sm">
              Esqueci minha senha
            </button>}
            {(isForgot || isReset) && <button type="button" disabled={loading} onClick={() => { if (isReset) onResetEnd?.(''); setIsForgot(false); setError(null); setNotice(''); }} className="block w-full min-h-11 mt-2 text-blue-300 font-bold text-sm">
              Voltar para entrar
            </button>}
            {signup !== 'closed' && !isForgot && !isReset && <button type="button" disabled={loading} onClick={() => { setIsSignUp(!isSignUp); setError(null); setNotice(''); }} className="block w-full min-h-11 mt-2 text-blue-300 font-bold text-sm">
              {isSignUp ? 'Já tenho conta — entrar' : 'Primeiro acesso? Criar conta'}
            </button>}

            <div className="mt-2 flex justify-center">
              <div className="h-1 w-16 rounded-full" style={{ background: 'linear-gradient(90deg, #1e40af, #3b82f6, #0ea5e9)' }}></div>
            </div>

          </div>
        </div>

        <footer className="login-footer text-center text-slate-400 text-xs mt-3 sm:mt-8 font-bold">
          <p>&copy; 2025 Gerenciamento Mei Digital.</p>
          <p className="uppercase text-[11px] tracking-[0.2em] font-black" style={{ background: 'linear-gradient(135deg, #38bdf8, #0ea5e9)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Organização & Crescimento
          </p>
          <p className="mt-1 text-slate-300">Versão {__APP_VERSION__} · {__BUILD_DATE__}</p>
        </footer>
      </div>
    </div>
  );
};

export default Login;

