import React, { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation as useReactI18NextTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LANGUAGES } from '../constants/translations';

const LanguageContext = createContext(undefined);

export const LanguageProvider = ({ children }) => {
  const { t, i18n } = useReactI18NextTranslation();

  const locale = i18n.language || 'en';

  const currentLanguage = LANGUAGES.find((lang) => lang.code === locale) || LANGUAGES[0];

  const changeLanguage = async (langCode) => {
    const languageExists = LANGUAGES.some((lang) => lang.code === langCode);
    if (languageExists) {
      await i18n.changeLanguage(langCode);
      try {
        await AsyncStorage.setItem('user-language', langCode);
      } catch (error) {
        console.error('Failed to save language', error);
      }
    }
  };

  const safeT = (key, options) => {
    if (key === undefined || key === null) return '';
    const lookupKey = String(key).trim();
    return t(lookupKey, options);
  };

  return (
    <LanguageContext.Provider
      value={{
        locale,
        t: safeT,
        changeLanguage,
        languages: LANGUAGES,
        currentLanguageName: currentLanguage.name,
        currentLanguageNativeName: currentLanguage.nativeName,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return context;
};
