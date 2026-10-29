import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import JSON translation files
import en from './locales/en.json';
import hi from './locales/hi.json';
import bn from './locales/bn.json';
import te from './locales/te.json';
import mr from './locales/mr.json';
import ta from './locales/ta.json';
import ur from './locales/ur.json';
import gu from './locales/gu.json';
import kn from './locales/kn.json';
import or from './locales/or.json';
import ml from './locales/ml.json';
import pa from './locales/pa.json';
import as from './locales/as.json';
import kok from './locales/kok.json';
import mai from './locales/mai.json';
import sa from './locales/sa.json';
import ks from './locales/ks.json';
import mni from './locales/mni.json';
import brx from './locales/brx.json';
import doi from './locales/doi.json';

const resources = {
  en: { translation: en },
  hi: { translation: hi },
  bn: { translation: bn },
  te: { translation: te },
  mr: { translation: mr },
  ta: { translation: ta },
  ur: { translation: ur },
  gu: { translation: gu },
  kn: { translation: kn },
  or: { translation: or },
  ml: { translation: ml },
  pa: { translation: pa },
  as: { translation: as },
  kok: { translation: kok },
  mai: { translation: mai },
  sa: { translation: sa },
  ks: { translation: ks },
  mni: { translation: mni },
  brx: { translation: brx },
  doi: { translation: doi },
};

// Retrieve system languages
const locales = Localization.getLocales();
const deviceLanguage = locales[0]?.languageCode || 'en';

const languageDetector = {
  type: 'languageDetector',
  async: true,
  detect: async (callback) => {
    try {
      const savedLanguage = await AsyncStorage.getItem('user-language');
      if (savedLanguage) {
        return callback(savedLanguage);
      }
    } catch (error) {
      console.log('Error reading language', error);
    }
    return callback(deviceLanguage);
  },
  init: () => {},
  cacheUserLanguage: async (language) => {
    try {
      await AsyncStorage.setItem('user-language', language);
    } catch (error) {
      console.log('Error saving language', error);
    }
  },
};

i18n
  .use(languageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    compatibilityJSON: 'v3', // Required for React Native/Hermes compatibility
    interpolation: {
      escapeValue: false, // React already safeguards from XSS
    },
  });

export default i18n;
