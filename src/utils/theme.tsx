import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'pillwise-theme';
const FONT_KEY = 'pillwise-font-size';
const HIGHLIGHT_KEY = 'pillwise-highlight';

interface SwatchColors {
  primary: string;
  light: string;
  dark: string;
}

type HighlightId = 'blue' | 'green' | 'purple' | 'orange' | 'teal' | 'pink' | 'red';

const SWATCHES: Record<HighlightId, SwatchColors> = {
  blue:   { primary: '#1565C0', light: '#5E92F3', dark: '#003C8F' },
  green:  { primary: '#2E7D32', light: '#81C784', dark: '#1B5E20' },
  purple: { primary: '#7B1FA2', light: '#CE93D8', dark: '#4A148C' },
  orange: { primary: '#E65100', light: '#FFB74D', dark: '#BF360C' },
  teal:   { primary: '#00695C', light: '#4DB6AC', dark: '#004D40' },
  pink:   { primary: '#C2185B', light: '#F48FB1', dark: '#880E4F' },
  red:    { primary: '#C62828', light: '#EF9A9A', dark: '#B71C1C' },
};

type FontSizeKey = 'xs' | 'sm' | 'base' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
type FontScaleName = 'small' | 'normal' | 'big';
type FontScales = Record<FontScaleName, Record<FontSizeKey, number>>;

const FONT_SCALES: FontScales = {
  small:  { xs: 10, sm: 11, base: 12, md: 13, lg: 14, xl: 15, '2xl': 16, '3xl': 18, '4xl': 20, '5xl': 24 },
  normal: { xs: 11, sm: 12, base: 13, md: 14, lg: 15, xl: 16, '2xl': 18, '3xl': 20, '4xl': 24, '5xl': 28 },
  big:    { xs: 12, sm: 13, base: 14, md: 15, lg: 16, xl: 17, '2xl': 20, '3xl': 22, '4xl': 26, '5xl': 30 },
};

interface AppColors extends SwatchColors {
  bg: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  danger: string;
  warning: string;
  success: string;
  accent: string;
}

interface ThemeContextValue {
  colors: AppColors;
  fonts: Record<FontSizeKey, number>;
  isDark: boolean;
  fontSize: FontScaleName;
  highlight: HighlightId;
  toggleTheme: (dark: boolean) => Promise<void>;
  setFont: (size: FontScaleName) => Promise<void>;
  setHL: (id: HighlightId) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(false);
  const [fontSize, setFontSize] = useState<FontScaleName>('normal');
  const [highlight, setHighlight] = useState<HighlightId>('blue');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const [theme, font, hl] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(FONT_KEY),
        AsyncStorage.getItem(HIGHLIGHT_KEY),
      ]);
      if (theme) setIsDark(theme === 'dark');
      if (font && ['small', 'normal', 'big'].includes(font)) setFontSize(font as FontScaleName);
      if (hl && hl in SWATCHES) setHighlight(hl as HighlightId);
    } catch {}
  };

  const toggleTheme = async (dark: boolean) => {
    setIsDark(dark);
    await AsyncStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
  };

  const setFont = async (size: FontScaleName) => {
    setFontSize(size);
    await AsyncStorage.setItem(FONT_KEY, size);
  };

  const setHL = async (id: HighlightId) => {
    setHighlight(id);
    await AsyncStorage.setItem(HIGHLIGHT_KEY, id);
  };

  const colors: AppColors = {
    bg: isDark ? '#121212' : '#F5F7FA',
    surface: isDark ? '#1E1E1E' : '#FFFFFF',
    textPrimary: isDark ? '#E0E0E0' : '#1A1A2E',
    textSecondary: isDark ? '#9E9E9E' : '#6B7280',
    border: isDark ? '#333' : '#E5E7EB',
    danger: '#EF5350',
    warning: '#FFA726',
    success: '#4CAF50',
    accent: '#26A69A',
    ...SWATCHES[highlight],
  };

  const fonts = FONT_SCALES[fontSize];

  const value: ThemeContextValue = { colors, fonts, isDark, fontSize, highlight, toggleTheme, setFont, setHL };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
