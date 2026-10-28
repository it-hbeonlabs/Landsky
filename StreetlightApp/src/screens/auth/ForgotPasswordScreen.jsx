import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import CustomButton from '@/components/CustomButton';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Roundness } from '@/constants/layout';
import { apiSendOtp } from '../../services/api';

export const ForgatPasswordScreen = () => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const styles = getStyles(colors);

  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    if (!email.trim()) {
      Alert.alert(t('error') || 'Error', t('pleaseEnterYourEmail') || 'Please enter your email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiSendOtp(email, 'reset_password');
      if (result.success) {
        setSubmitted(true);
        navigation.navigate('Otp', { email, isForgotPassword: true });
      } else {
        Alert.alert(t('error') || 'Error', result.error || t('failedToProcessRequest') || 'Failed to process request.');
      }
    } catch (error) {
      console.log('Forgot password error:', error);
      Alert.alert(t('error') || 'Error', t('unableToConnectServer') || 'Unable to connect to the server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.title}>{t('forgotPasswordTitle') || 'Forgot Password'}</Text>
            <Text style={styles.subtitle}>
              {submitted
                ? t('passwordResetSubmitted') || 'If that email is registered, your password reset request has been submitted. Please contact your administrator to complete the reset.'
                : t('forgotPasswordDesc') || 'Enter your registered email address and we\'ll process your password reset request.'}
            </Text>
          </View>

          {!submitted ? (
            <View style={styles.form}>
              <Text style={styles.inputLabel}>{t('emailAddressLabel') || 'EMAIL ADDRESS'}</Text>
              <TextInput
                style={styles.input}
                placeholder={t('enterEmailPlaceholder') || 'Enter your email'}
                placeholderTextColor={colors.textMuted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                textContentType="none"
                importantForAutofill="no"
                editable={!isSubmitting}
              />
              <CustomButton
                title={isSubmitting ? t('submitting') || 'Submitting...' : t('submitRequest') || 'Submit Request'}
                onPress={handleSubmit}
                style={styles.submitBtn}
                disabled={isSubmitting}
              />
              <CustomButton
                title={t('goBackToLogin') || 'Go Back to Login'}
                variant="secondary"
                onPress={() => navigation.goBack()}
                style={{ marginTop: Spacing.sm }}
              />
            </View>
          ) : (
            <View style={styles.form}>
              <CustomButton
                title={t('goBackToLogin') || 'Go Back to Login'}
                variant="secondary"
                onPress={() => navigation.goBack()}
                style={{ marginTop: Spacing.sm }}
              />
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
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  title: {
    ...Typography.h2,
    color: colors.text,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  subtitle: {
    ...Typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  form: {
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    marginBottom: Spacing.sm,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.md,
    height: 48,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: Spacing.lg,
  },
  submitBtn: {
    marginTop: Spacing.md,
    backgroundColor: colors.accentDark,
  },
  backBtn: {
    marginTop: Spacing.sm,
    backgroundColor: 'transparent',
    borderWidth: 1.2,
    borderColor: colors.border,
  },
});

export default ForgatPasswordScreen;
