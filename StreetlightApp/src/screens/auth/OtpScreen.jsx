import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/context/ThemeContext';
import { Typography } from '@/constants/typography';
import { Spacing } from '@/constants/spacing';
import { Roundness } from '@/constants/layout';
import { Ionicons } from '@expo/vector-icons';
import { CustomInput } from '@/components/CustomInput';
import { CustomButton } from '@/components/CustomButton';
import { useApp } from '@/context/AppContext';

const OtpScreen = ({ navigation, route }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { registerUser, verifyOtp, sendOtp } = useApp();
  
  // Get registration data passed from RegisterScreen
  const registrationData = route.params || {};
  const email = registrationData.email || 'user@example.com';
  const isForgotPassword = registrationData.isForgotPassword || false;

  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(true);

  React.useEffect(() => {
    let isMounted = true;
    const initiateOtp = async () => {
      setError('');
      if (isForgotPassword) {
        setIsSending(false);
        return;
      }
      setIsSending(true);
      const res = await sendOtp(email);
      if (isMounted) {
        setIsSending(false);
        if (!res.success) {
          setError(res.error || t('failedToSendOtp') || 'Failed to send OTP.');
        }
      }
    };
    initiateOtp();
    return () => { isMounted = false; };
  }, [email, sendOtp]);

  const handleVerify = async () => {
    setError('');
    
    if (otp.length !== 6) {
      setError(t('invalidOtp') || 'Please enter a valid 6-digit OTP.');
      return;
    }

    setLoading(true);

    try {
      if (isForgotPassword) {
        setLoading(false);
        navigation.navigate('SetPassword', { email, otp });
        return;
      }

      // 1. Verify the OTP against the backend (for registration):
      const otpResult = await verifyOtp(email, otp, 'register');
      if (!otpResult.success) {
        setError(otpResult.error || t('invalidOtp') || 'Invalid OTP.');
        setLoading(false);
        return;
      }

      // 2. Once verified, perform the actual registration:
      const result = await registerUser(
        registrationData.firstName,
        registrationData.lastName,
        registrationData.username,
        registrationData.email,
        registrationData.phone,
        '', // departmentName
        registrationData.password,
        registrationData.roleForBackend,
        registrationData.parentEmail
      );

      if (!result.success) {
        setError(result.error || t('regFailed') || 'Registration failed.');
      } else {
        // Successfully registered!
        navigation.navigate('Login');
      }
    } catch (err) {
      setError(t('regFailed') || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const styles = getStyles(colors);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={28} color={colors.text} />
        </Pressable>
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView 
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          
          <View style={styles.topSection}>
            <View style={styles.iconContainer}>
              <Ionicons name="mail-outline" size={80} color={colors.accent} />
            </View>

            <Text style={styles.title}>{t('verifyEmail') || 'Verify Email'}</Text>
            
            <Text style={styles.subtitle}>
              {t('codeSentTo') || "We've sent a 6-digit code to"}{'\n'}
              <Text style={styles.emailText}>{email}</Text>
            </Text>

            {isSending && !error ? (
              <Text style={{ ...styles.subtitle, color: colors.accent, marginBottom: Spacing.md, fontWeight: '600' }}>
                {t('sendingOtp') || 'Sending OTP...'}
              </Text>
            ) : null}

            {error ? (
              <Text style={styles.errorText}>{error}</Text>
            ) : null}
          </View>

          <View style={styles.middleSection}>
            <View style={styles.inputWrapper}>
              <CustomInput
                label={t('otpLabel') || 'ONE-TIME PASSWORD'}
                value={otp}
                onChangeText={(text) => {
                  setError('');
                  setOtp(text.replace(/[^0-9]/g, '').slice(0, 6));
                }}
                placeholder={t('otpPlaceholder') || 'Enter 6-digit'}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                style={styles.otpInputContainer}
              />
            </View>

            <CustomButton
              title={isForgotPassword ? (t('submit') || 'Submit') : (t('verifyAndRegister') || 'Verify & Register')}
              onPress={handleVerify}
              loading={loading}
              disabled={isSending}
              style={styles.verifyButton}
            />
          </View>

          {!isForgotPassword && (
            <View style={styles.bottomSection}>
              <Pressable onPress={() => navigation.navigate('Login')} style={styles.signInLink}>
                <Text style={styles.signInText}>
                  {t('clickHereTo') || 'Click here to '} <Text style={styles.signInTextBold}>{t('signInBold') || 'Sign-In'}</Text>
                </Text>
              </Pressable>
            </View>
          )}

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
  header: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    width: '100%',
    alignItems: 'flex-start',
  },
  backButton: {
    padding: Spacing.sm,
    marginLeft: -Spacing.md,
  },
  keyboardView: {
    flex: 1,
    width: '100%',
  },
  contentContainer: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xxl * 1.5,
  },
  topSection: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    marginTop: Spacing.xxl,
  },
  middleSection: {
    flex: 1,
    width: '100%',
    maxWidth: 400,
    marginTop: Spacing.xxl,
    // justifyContent: 'center',
  },
  bottomSection: {
    width: '100%',
    alignItems: 'center',
  },
  iconContainer: {
    width: 110,
    height: 110,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentLight || 'rgba(0, 176, 96, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.h2,
    color: colors.text,
    marginBottom: Spacing.xs,
    textAlign: 'center',
    fontWeight: '700',
  },
  subtitle: {
    ...Typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: Spacing.xl,
    lineHeight: 22,
  },
  emailText: {
    color: colors.text,
    fontWeight: '600',
  },
  inputWrapper: {
    width: '100%',
    marginBottom: Spacing.md,
  },
  otpInputContainer: {
    // Custom overrides if needed
  },
  errorText: {
    ...Typography.caption,
    color: colors.danger,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  verifyButton: {
    width: '100%',
    marginBottom: Spacing.lg,
  },
  signInLink: {
    padding: Spacing.sm,
  },
  signInText: {
    ...Typography.body,
    color: colors.textMuted,
  },
  signInTextBold: {
    fontWeight: '700',
    color: colors.accent,
  },
});

export default OtpScreen;
