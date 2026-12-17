import { useSyncExternalStore } from 'react';

const root = document.documentElement;

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
};

export const useTheme = () =>
  useSyncExternalStore(subscribe, () => (root.dataset.theme === 'dark' ? 'dark' : 'light') as 'dark' | 'light');

export function toggleTheme() {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {
    // Private windows may refuse storage. The theme still applies until the tab closes.
  }
}
