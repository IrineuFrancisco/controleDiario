import React, { useState } from 'react';
import { Lock, User, LogIn, ShieldCheck, AlertCircle } from 'lucide-react';
import { loginInstructor } from '../services/diarioService';

const LoginView = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await loginInstructor(username, password);
      onLoginSuccess(user);
    } catch (err) {
      setError(err.message || 'Não foi possível entrar. Verifique usuário e senha.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-senai-dark senai-stripes flex flex-col justify-between">
      {/* Faixa superior vermelha SENAI-SP */}
      <div className="h-1.5 bg-senai-red w-full" />

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-senai-charcoal rounded-xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
          {/* Cabeçalho institucional */}
          <div className="bg-senai-dark px-6 py-6 text-white border-b-4 border-senai-red">
            <img
              src="/senai_logo.png"
              alt="Logo SENAI-SP"
              className="h-10 w-auto rounded-[2px] shadow-sm"
            />
            <h1 className="mt-4 text-lg font-black uppercase tracking-tight">
              Diário de Classe <span className="text-senai-red">· 2027</span>
            </h1>
            <p className="text-xs text-neutral-300 mt-0.5">
              Acesso restrito aos instrutores · Unidade Osvaldo Cruz – SP
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2.5 text-xs text-senai-red-dark dark:text-red-300 font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1.5">
                E-mail Institucional (SENAI-SP)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="nome.sobrenome@sp.senai.br"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1.5">
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-senai-dark text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-senai-red"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-extrabold uppercase tracking-wider bg-senai-red hover:bg-senai-red-dark disabled:opacity-60 text-white shadow-sm transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? 'Validando acesso...' : 'Entrar no Diário'}
            </button>

            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
              <ShieldCheck className="w-4 h-4 text-senai-red shrink-0" />
              <span>Servidor local offline · Sessão protegida por cookie HttpOnly.</span>
            </div>
          </form>
        </div>
      </div>

      <footer className="py-3 text-center text-[11px] text-neutral-400">
        SENAI-SP · Serviço Nacional de Aprendizagem Industrial · Rede Interna
      </footer>
    </div>
  );
};

export default LoginView;
