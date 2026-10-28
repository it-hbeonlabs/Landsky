import React, { useState, useEffect } from 'react';
import i18n from './src/i18n/i18n';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { AppProvider, useApp } from './src/context/AppContext';
import { LanguageProvider } from './src/context/LanguageContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ActivityIndicator, View } from 'react-native';
import AuthStack from './src/navigation/AuthStack';
import MainNavigator from './src/navigation/MainNavigator';

function NavigationWrapper() {
  const { user, isLoading } = useApp();
  const { colors } = useTheme();

  // Show loading indicator while checking stored auth tokens
  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return user ? <MainNavigator /> : <AuthStack />;
}

function MainAppContent() {
  const { isDark, colors } = useTheme();

  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    dark: isDark,
    colors: {
      ...baseTheme.colors,
      primary: colors.accent,
      background: colors.primary,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NavigationContainer theme={navigationTheme}>
        <NavigationWrapper />
      </NavigationContainer>
    </>
  );
}

export default function App() {
  const [isI18nInitialized, setIsI18nInitialized] = useState(false);

  useEffect(() => {
    const handleInit = () => setIsI18nInitialized(true);
    if (i18n.isInitialized) {
      setIsI18nInitialized(true);
    } else {
      i18n.on('initialized', handleInit);
    }
    return () => {
      i18n.off('initialized', handleInit);
    };
  }, []);

  if (!isI18nInitialized) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0B0F19' }} /> // Dark fallback to prevent white flash
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <LanguageProvider>
          <AppProvider>
            <MainAppContent />
          </AppProvider>
        </LanguageProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
