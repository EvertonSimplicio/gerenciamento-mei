import { useEffect, useState } from 'react';

// A escolha fica guardada neste aparelho. public/theme.js aplica a mesma chave ao abrir a página.
export type Theme = 'light' | 'dark';
const KEY = 'mei_theme';
const current = (): Theme => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#1e293b' : '#2563eb';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);
  useEffect(() => {
    // Acompanha a troca feita em outra aba.
    const sync = (event: StorageEvent) => {
      if (event.key !== KEY) return;
      const next: Theme = event.newValue === 'dark' ? 'dark' : 'light';
      apply(next); setTheme(next);
    };
    addEventListener('storage', sync);
    return () => removeEventListener('storage', sync);
  }, []);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    apply(next); setTheme(next);
    try { localStorage.setItem(KEY, next); } catch {}
  };
  return { theme, toggle };
}
