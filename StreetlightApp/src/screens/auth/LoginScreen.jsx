import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import CustomButton from '@/components/CustomButton';
import CustomInput from '@/components/CustomInput';
import { Roundness } from '@/constants/layout';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useApp } from '@/context/AppContext';
import { useTranslation } from '@/context/LanguageContext';
import { useTheme } from '@/context/ThemeContext';

export const LoginScreen = () => {
  const { loginUser } = useApp();
  const { t, locale, languages } = useTranslation();
  const navigation = useNavigation();
  const { colors } = useTheme();

  const styles = getStyles(colors);

  // Form states
  const [loginId, setLoginId] = useState(''); // Can be Username or Phone number
  const [password, setPassword] = useState('');

  // Error states
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectedLanguage = languages.find(l => l.code === locale) || languages[0];

  const validate = () => {
    const newErrors = {};

    if (!loginId.trim()) {
      newErrors.loginId = t('usernameOrPhoneRequired');
    }

    if (!password) {
      newErrors.password = t('passwordRequired');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLogin = async () => {
    setGeneralError('');

    if (!validate()) {
      return;
    }

    setLoading(true);

    try {
      const result = await loginUser(loginId, password);

      console.log('LOGIN RESULT:', result);

      if (!result.success) {
        setGeneralError(
          result.error || t('authFailed')
        );
      }

    } catch (error) {
      console.error('LOGIN SCREEN ERROR:', error);

      setGeneralError(
        'Unable to connect to the server. Please try again.'
      );

    } finally {
      setLoading(false);
    }
  };

  const fillTestCredentials = () => {
    setLoginId('rohit');
    setPassword('Rohit123');
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Bar for Language Selector */}
      <View style={styles.topBar}>
        <Pressable
          style={styles.dropdownBtn}
          onPress={() => navigation.navigate('Language')}
        >
          <Ionicons name="globe-outline" size={16} color={colors.accentDark} />
          <Text style={styles.dropdownBtnText}>{selectedLanguage.name}</Text>
          <Ionicons
            name="chevron-forward"
            size={12}
            color={colors.textMuted}
            style={{ marginLeft: 4 }}
          />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Logo / Brand Header */}
          <View style={styles.header}>
            <View style={styles.logoBorder}>
              <View style={styles.logoContainer}>
                <Image
                  source={require('../../../assets/LandSky_logo.png')}
                  style={styles.logoImage}
                />
              </View>
            </View>
            <Text style={styles.title}>{t('companyName') || 'LandSky Systems Pvt. Ltd'}</Text>
            <Text style={styles.subtitle}>{t('appSubtitle') || 'Streetlight Management'}</Text>
          </View>

          {/* Login Form */}
          <View style={styles.form}>
            {generalError ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={20} color={colors.danger} style={{ marginRight: 8 }} />
                <Text style={styles.errorBoxText}>{generalError}</Text>
              </View>
            ) : null}

            <CustomInput
              label={t('usernameOrPhone')}
              value={loginId}
              onChangeText={setLoginId}
              placeholder={t('usernameOrPhonePlaceholder')}
              keyboardType="default"
              iconName="person"
              error={errors.loginId}
            />

            <CustomInput
              label={t('passwordLabel')}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              secureTextEntry
              iconName="lock-closed"
              error={errors.password}
            />

            <CustomButton
              title={t('login')}
              onPress={handleLogin}
              loading={loading}
              style={styles.submitBtn}
            />

            <View style={{ alignItems: 'flex-end' }}>
              <CustomButton
                title={t('forgotPassword') || 'Forgot Password?'}
                variant="link"
                onPress={() => navigation.navigate('ForgatPassword')}
                style={{ height: 'auto', paddingTop: 8, paddingBottom: 0 }}
              />
            </View>
          </View>

          {/* Test Credentials Helper - Superadmin */}
          {/* <Pressable onPress={fillTestCredentials} style={[styles.helperCard, { marginBottom: Spacing.md }]}>
            <View style={styles.helperHeader}>
              <Ionicons name="key-outline" size={14} color={colors.accentDark} style={{ marginRight: 4 }} />
              <Text style={styles.helperTitle}>{t('quickAccess')} (Superadmin)</Text>
            </View>
            <Text style={styles.helperText}>
              {t('quickAccessDesc') || 'Tap here to autofill superadmin credentials.'}
            </Text>
          </Pressable> */}

          {/* Link to Register */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('clickToRegister')}</Text>
            <CustomButton
              title={t('registerHere')}
              variant="link"
              onPress={() => navigation.navigate('Register')}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    height: 48,
    zIndex: 100,
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1.2,
    borderRadius: Roundness.round,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  dropdownBtnText: {
    ...Typography.caption,
    color: colors.text,
    fontWeight: '700',
    marginLeft: 5,
    fontSize: 12,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoBorder: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: colors.accentLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  logoContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  title: {
    ...Typography.caption,
    color: colors.accentDark,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 4,
    textAlign: 'center',
  },
  subtitle: {
    ...Typography.h2,
    color: colors.text,
    textAlign: 'center',
  },
  form: {
    marginBottom: Spacing.md,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerBg,
    padding: Spacing.md,
    borderRadius: Roundness.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorBoxText: {
    ...Typography.caption,
    color: colors.danger,
    fontWeight: '600',
    flex: 1,
  },
  submitBtn: {
    marginTop: Spacing.md,
    backgroundColor: colors.accentDark,
  },
  helperCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: Roundness.md,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderStyle: 'dashed',
  },
  helperHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  helperTitle: {
    ...Typography.caption,
    color: colors.accentDark,
    fontWeight: '700',
  },
  helperText: {
    ...Typography.caption,
    color: colors.textMuted,
    lineHeight: 16,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.sm,
  },
  footerText: {
    ...Typography.body,
    color: colors.textMuted,
  },
  footerText: {
    ...Typography.body,
    color: colors.textMuted,
  },
});

export default LoginScreen;
