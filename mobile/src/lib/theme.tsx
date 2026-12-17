import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export const fonts = {
  display: 'Gabarito_600SemiBold',
  regular: 'Onest_400Regular',
  medium: 'Onest_500Medium',
  semibold: 'Onest_600SemiBold',
};

const light = {
  dark: false,
  ink: '#2A1408',
  muted: '#6B4A38',
  line: 'rgba(74,34,10,0.14)',
  accent: '#A93A04',
  good: '#1F6B3A',
  warn: '#7A5200',
  bad: '#96132B',
  goodFill: 'rgba(31,107,58,0.14)',
  warnFill: 'rgba(160,110,0,0.17)',
  badFill: 'rgba(150,19,43,0.12)',
  accentFill: 'rgba(194,65,12,0.14)',
  mutedFill: 'rgba(107,74,56,0.14)',
  glass: 'rgba(255,255,255,0.62)',
  glassEdge: 'rgba(255,255,255,0.95)',
  field: 'rgba(255,255,255,0.8)',
  bar: 'rgba(255,245,236,0.74)',
  solid: '#FFF8F2',
  shadow: '#8C3A08',
  sky: ['#FFC592', '#FFE0C4', '#FFF4EA'] as const,
  beam: 'rgba(255,255,255,0.5)',
  glow: '#FFE08A',
  skeleton: 'rgba(74,34,10,0.10)',
};

export type Theme = typeof light;

const dark: Theme = {
  dark: true,
  ink: '#FFF1E6',
  muted: '#D3B29C',
  line: 'rgba(255,210,175,0.18)',
  accent: '#FFB27A',
  good: '#8FDCA0',
  warn: '#FFCB6B',
  bad: '#FF9BA6',
  goodFill: 'rgba(143,220,160,0.16)',
  warnFill: 'rgba(255,203,107,0.16)',
  badFill: 'rgba(255,155,166,0.18)',
  accentFill: 'rgba(255,178,122,0.18)',
  mutedFill: 'rgba(211,178,156,0.18)',
  glass: 'rgba(255,160,95,0.13)',
  glassEdge: 'rgba(255,205,165,0.26)',
  field: 'rgba(24,10,3,0.5)',
  bar: 'rgba(46,24,13,0.78)',
  solid: '#301A0F',
  shadow: '#000000',
  sky: ['#1D0D05', '#2E160A', '#1A0B04'] as unknown as Theme['sky'],
  beam: 'rgba(255,130,50,0.09)',
  glow: '#7A3C0C',
  skeleton: 'rgba(255,210,175,0.14)',
};

/** Burnt orange for actions and gold for scanning, the one that matters most. Both work on either theme. */
export const BRAND = '#C2410C';
export const GOLD = '#FFB547';

export type ThemeChoice = 'system' | 'light' | 'dark';

const ThemeContext = createContext<{ theme: Theme; choice: ThemeChoice; setChoice(choice: ThemeChoice): void }>({
  theme: light,
  choice: 'system',
  setChoice: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoice] = useState<ThemeChoice>('system');

  useEffect(() => {
    void AsyncStorage.getItem('theme').then((saved) => {
      if (saved === 'light' || saved === 'dark') setChoice(saved);
    });
  }, []);

  const value = useMemo(
    () => ({
      theme: (choice === 'system' ? system : choice) === 'dark' ? dark : light,
      choice,
      setChoice(next: ThemeChoice) {
        setChoice(next);
        void AsyncStorage.setItem('theme', next);
      },
    }),
    [choice, system],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export const useTheme = () => use(ThemeContext).theme;
export const useThemeChoice = () => use(ThemeContext);
