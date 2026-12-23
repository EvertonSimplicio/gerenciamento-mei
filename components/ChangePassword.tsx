import React, { useState } from 'react';
import { api } from '../lib/localApi';

export default function ChangePassword() {
  const [currentPassword,setCurrent]=useState('');
  const [password,setPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState(false);
  async function save(event:React.FormEvent) {
    event.preventDefault(); if(busy)return;setBusy(true);setMessage('');
    try {
      if(password!==confirmation)throw new Error('As senhas não coincidem.');
      await api('/auth/password','POST',{currentPassword,password});
      setCurrent('');setPassword('');setConfirmation('');setError(false);setMessage('Senha alterada com sucesso.');
    } catch(e) {setError(true);setMessage(e instanceof Error?e.message:'Não foi possível alterar a senha.');}
    finally {setBusy(false);}
  }
  return <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
    <h3 className="font-bold text-lg mb-2">Alterar senha</h3>
    <p className="text-sm text-slate-500 mb-4">Ao trocar a senha, os outros aparelhos conectados saem da conta.</p>
    <form onSubmit={save} className="space-y-3">
      <label className="block text-sm font-semibold">Senha atual<input className="block w-full border rounded-xl p-3 mt-1" type="password" autoComplete="current-password" required maxLength={256} value={currentPassword} onChange={e=>setCurrent(e.target.value)}/></label>
      <label className="block text-sm font-semibold">Nova senha<input className="block w-full border rounded-xl p-3 mt-1" type="password" autoComplete="new-password" required minLength={8} maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/></label>
      <label className="block text-sm font-semibold">Confirmar nova senha<input className="block w-full border rounded-xl p-3 mt-1" type="password" autoComplete="new-password" required minLength={8} maxLength={256} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>
      <button disabled={busy} className="bg-blue-600 text-white rounded-xl px-5 py-3 font-bold disabled:opacity-50">{busy?'Salvando...':'Alterar senha'}</button>
      {message&&<p role={error?'alert':'status'} className={error?'text-red-600':'text-emerald-700'}>{message}</p>}
    </form>
  </section>;
}
