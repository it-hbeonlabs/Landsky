import React, { createContext, useContext, useState } from 'react';
import { useColorScheme } from 'react-native';

const ThemeContext = createContext(undefined);

export const LightColors = {
  primary: '#F5F6F8',       // Light gray/off-white background
  surface: '#ffffffff',       // Pure white for cards, inputs, and overlays
  surfaceDark: '#EBF2EE',   // Neutral soft green tint for navigation active highlight
  border: '#E2E8F0',        // Light gray border
  text: '#111111',          // Dark charcoal for headers and primary text
  textMuted: '#666666',     // Medium gray for secondary descriptions
  textDark: '#999999',      // Lighter gray for placeholder text and disabled fields

  accent: '#00B060',        // Vibrant green for primary buttons, active tabs, and highlights
  accentLight: '#E6F7ED',   // Soft green highlight background
  accentDark: '#008C4C',    // Deep green for active pressed state / dark elements

  success: '#00B060',       // Vibrant green (Status: ON)
  successBg: 'rgba(0, 176, 96, 0.1)',

  danger: '#EF4444',        // Bright red (Status: OFF / Logout buttons)
  dangerBg: 'rgba(239, 68, 68, 0.1)',

  info: '#3B82F6',          // Light blue (Notifications, info icons)
  infoBg: 'rgba(59, 130, 246, 0.1)',

  cardShadow: 'rgba(0, 0, 0, 0.04)', // Neutral shadow for cards
};

export const DarkColors = {
  primary: '#000000ff',       // Neutral dark background
  surface: '#000000ff',       // Neutral dark gray surface
  surfaceDark: '#2D2D2D',   // Slightly lighter dark surface
  border: '#191919ff',        // Dark border
  text: '#767676ff',          // White for body/titles
  textMuted: '#626262ff',     // Light gray for description text
  textDark: '#707070',      // Darker gray for placeholder text

  accent: '#00B060',        // Vibrant green accent
  accentLight: 'rgba(0, 176, 96, 0.15)', // Light green highlight background
  accentDark: '#008C4C',    // Deep green active state

  success: '#00B060',       // Vibrant green
  successBg: 'rgba(0, 176, 96, 0.2)',

  danger: '#F87171',        // Bright red
  dangerBg: 'rgba(248, 113, 113, 0.2)',

  info: '#60A5FA',          // Soft blue
  infoBg: 'rgba(96, 165, 250, 0.2)',

  cardShadow: 'rgba(0, 0, 0, 0.4)', // Solid dark shadow for depth
};

export const ThemeProvider = ({ children }) => {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState('system'); // 'light', 'dark', 'system'

  const theme = themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;
  const isDark = theme === 'dark';
  const colors = isDark ? DarkColors : LightColors;

  const toggleTheme = () => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <ThemeContext.Provider value={{ theme, themeMode, setThemeMode, isDark, toggleTheme, colors }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

export default ThemeContext;
