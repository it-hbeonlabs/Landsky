import React, { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CustomButton } from '@/components/CustomButton';
import { CustomInput } from '@/components/CustomInput';
import { useTheme } from '@/context/ThemeContext';
import { useTranslation } from '@/context/LanguageContext';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { Roundness } from '@/constants/layout';
import { Ionicons } from '@expo/vector-icons';
import { apiResetPassword } from '../../services/api';

const SetPasswordScreen = () => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const route = useRoute();
  const styles = getStyles(colors);

  const email = route.params?.email || '';
  const otp = route.params?.otp || '';
  
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!password.trim() || !confirmPassword.trim()) {
      Alert.alert(t('error') || 'Error', t('pleaseFillInAllFields') || 'Please fill in all fields.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert(t('error') || 'Error', t('passwordsMatch') || 'Passwords do not match.');
      return;
    }

    if (
      password.length < 12 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)
    ) {
      Alert.alert(
        t('error') || 'Warning',
        'Password must be at least 12 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiResetPassword(email, otp, password);
      if (result.success) {
        Alert.alert(t('success') || 'Success', t('passwordChangedSuccess') || 'Password has been changed successfully', [
          { text: t('ok') || 'OK', onPress: () => navigation.navigate('Login') }
        ]);
      } else {
        Alert.alert(t('error') || 'Error', result.error || t('failedToUpdatePassword') || 'Failed to update password.');
      }
    } catch (error) {
      Alert.alert(t('error') || 'Error', t('failedToUpdatePassword') || 'Failed to update password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topHeader}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={28} color={colors.text} />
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
          <View style={styles.header}>
            <Text style={styles.title}>{t('setNewPasswordTitle') || 'Set New Password'}</Text>
            <Text style={styles.subtitle}>
              {t('setNewPasswordDesc') || 'Create a new password for your account.'}
            </Text>
          </View>

          <View style={styles.form}>
            <CustomInput
              label={t('newPasswordLabel') || 'NEW PASSWORD'}
              value={password}
              onChangeText={setPassword}
              placeholder={t('enterNewPasswordPlaceholder') || 'Enter new password (min 12 chars)'}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              iconName="lock-closed"
              editable={!isSubmitting}
              style={{ marginBottom: 0 }}
            />
            
            <Text style={{ ...Typography.caption, color: colors.textMuted, marginTop: 0, marginBottom: Spacing.sm }}>
              {t('passwordMinCharsHint') || '(Password must be at least 12 characters with uppercase, lowercase, number & special character)'}
            </Text>
            
            <CustomInput
              label={t('confirmNewPasswordLabel') || 'CONFIRM NEW PASSWORD'}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder={t('confirmNewPasswordPlaceholder') || 'Confirm new password'}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              iconName="lock-closed"
              editable={!isSubmitting}
              style={{ marginTop: Spacing.lg }}
            />

            <CustomButton
              title={t('submit') || 'Submit'}
              onPress={handleSubmit}
              loading={isSubmitting}
              style={styles.submitBtn}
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
  topHeader: {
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
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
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
    marginBottom: Spacing.md,
  },
  form: {
    marginBottom: Spacing.xxl,
  },
  submitBtn: {
    marginTop: Spacing.xxl,
    backgroundColor: colors.accentDark,
  },
});

export default SetPasswordScreen;
