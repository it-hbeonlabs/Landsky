import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  Pressable,
  View,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import CustomButton from '@/components/CustomButton';
import CustomInput from '@/components/CustomInput';
import { useTheme } from '@/context/ThemeContext';
import { Roundness } from '@/constants/layout';
import { Spacing } from '@/constants/spacing';
import { Typography } from '@/constants/typography';
import { useApp } from '@/context/AppContext';
import { useTranslation } from '@/context/LanguageContext';

export const RegisterScreen = () => {
  const { sendOtp } = useApp();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  
  const styles = getStyles(colors);

  // Form states
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accountType, setAccountType] = useState('New Client Organization');
  const [accountTypeModalVisible, setAccountTypeModalVisible] = useState(false);
  const [primaryClientEmail, setPrimaryClientEmail] = useState('');

  const accountTypeOptions = [
    { label: t('newClientOrg') || 'New Client Organization', value: 'New Client Organization' },
    { label: t('joinExistingTeam') || 'Join Existing Client Team', value: 'Join Existing Client Team' },
    { label: t('installer') || 'Installer', value: 'Installer' },
  ];

  // Error states
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const newErrors = {};

    if (!firstName.trim()) newErrors.firstName = t('firstNameRequired') || 'Required';
    if (!lastName.trim()) newErrors.lastName = t('lastNameRequired') || 'Required';
    
    if (!email.trim()) {
      newErrors.email = t('emailRequired') || 'Required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = t('emailInvalid') || 'Invalid email';
    }

    if (!username.trim()) {
      newErrors.username = t('usernameRequired') || 'Required';
    } else if (username.trim().length < 4) {
      newErrors.username = t('usernameMin') || 'Min 4 chars';
    }

    if (!phone.trim()) {
      newErrors.phone = t('phoneRequired') || 'Required';
    } else if (!/^\+?\d{10,15}$/.test(phone.trim().replace(/[^0-9+]/g, ''))) {
      newErrors.phone = t('phoneInvalid') || 'Invalid phone';
    }

    if (!password) {
      newErrors.password = t('passwordRequired') || 'Required';
    } else if (
      password.length < 12 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)
    ) {
      newErrors.password = 'Min 12 chars with upper, lower, number & special char';
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = t('confirmPasswordRequired') || 'Required';
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = t('passwordsMatch') || 'Passwords do not match.';
    }

    if (accountType === 'Installer' || accountType === 'Join Existing Client Team') {
      if (!primaryClientEmail.trim()) {
        newErrors.primaryClientEmail = t('emailRequired') || 'Required';
      } else if (!/\S+@\S+\.\S+/.test(primaryClientEmail)) {
        newErrors.primaryClientEmail = t('emailInvalid') || 'Invalid email';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleRegister = async () => {
    setGeneralError('');
    if (!validate()) return;

    setLoading(true);
    
    // Map account type to allowed self-registration backend role
    let roleForBackend = 'user';
    if (accountType === 'Installer') {
      roleForBackend = 'installer';
    } else {
      roleForBackend = 'user';
    }
    
    try {
      // Immediately navigate to OTP Screen, OTP will be sent by OtpScreen on mount
      navigation.navigate('Otp', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        roleForBackend,
        parentEmail: (accountType === 'Installer' || accountType === 'Join Existing Client Team') ? primaryClientEmail.trim() : ''
      });
    } catch (error) {
      setGeneralError(t('regFailed') || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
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
          {/* Header branding */}
          <View style={styles.header}>
            <View style={styles.logoBorder}>
              <View style={styles.logoContainer}>
                <Image
                  source={require('../../../assets/LandSky_logo.png')}
                  style={styles.logoImage}
                />
              </View>
            </View>
            <Text style={styles.title}>{t('createAccountTitle') || 'CREATE ACCOUNT'}</Text>
            <Text style={styles.subtitle}>{t('joinPlatformSubtitle') || 'Join the Smart Street Lighting Platform'}</Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            {generalError ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={20} color={colors.danger} style={{ marginRight: 8 }} />
                <Text style={styles.errorBoxText}>{generalError}</Text>
              </View>
            ) : null}

            <View style={styles.row}>
              <View style={styles.col}>
                <CustomInput
                  label={t('firstNameStar') || 'FIRST NAME *'}
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder={t('firstNamePlaceholder') || 'Enter first name'}
                  error={errors.firstName}
                />
              </View>
              <View style={styles.col}>
                <CustomInput
                  label={t('lastNameStar') || 'LAST NAME *'}
                  value={lastName}
                  onChangeText={setLastName}
                  placeholder={t('lastNamePlaceholder') || 'Enter last name'}
                  error={errors.lastName}
                />
              </View>
            </View>

            <CustomInput
              label={t('emailAddressStar') || 'EMAIL ADDRESS *'}
              value={email}
              onChangeText={setEmail}
              placeholder={t('emailPlaceholderRegister') || 'Email'}
              keyboardType="email-address"
              autoCapitalize="none"
              iconName="mail-outline"
              error={errors.email}
            />

            <CustomInput
              label={t('usernameStar') || 'USERNAME *'}
              value={username}
              onChangeText={setUsername}
              placeholder={t('usernamePlaceholder') || 'Username'}
              autoCapitalize="none"
              iconName="person-outline"
              error={errors.username}
            />

            <CustomInput
              label={t('phoneStar') || 'PHONE *'}
              value={phone}
              onChangeText={setPhone}
              placeholder={t('phonePlaceholder') || 'Phone'}
              keyboardType="phone-pad"
              iconName="call-outline"
              error={errors.phone}
            />

            <CustomInput
              label={t('passwordStar') || 'PASSWORD *'}
              value={password}
              onChangeText={setPassword}
              placeholder={t('passwordPlaceholder') || 'Password (min 12 chars)'}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              iconName="lock-closed-outline"
              error={errors.password}
            />

            <CustomInput
              label={t('confirmPasswordStar') || 'CONFIRM PASSWORD *'}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder={t('confirmPasswordPlaceholder') || 'Confirm password'}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              iconName="lock-closed-outline"
              error={errors.confirmPassword}
            />

            <View style={styles.fieldGroup}>
              <Text style={styles.dropdownLabel}>{t('accountTypeLabel') || 'ACCOUNT TYPE'}</Text>
              <Pressable
                style={[styles.dropdownContainer, accountTypeModalVisible && styles.dropdownActive]}
                onPress={() => setAccountTypeModalVisible(true)}
              >
                <Ionicons 
                  name="person-circle-outline" 
                  size={20} 
                  color={accountTypeModalVisible ? colors.accent : colors.textMuted} 
                  style={styles.dropdownIcon} 
                />
                <Text style={styles.dropdownText}>
                  {accountTypeOptions.find(opt => opt.value === accountType)?.label || accountType}
                </Text>
              </Pressable>
            </View>

            {(accountType === 'Installer' || accountType === 'Join Existing Client Team') && (
              <CustomInput
                label={t('primaryClientEmailStar') || 'PRIMARY CLIENT EMAIL *'}
                value={primaryClientEmail}
                onChangeText={setPrimaryClientEmail}
                placeholder={t('primaryClientEmailPlaceholder') || 'Enter primary client email'}
                keyboardType="email-address"
                autoCapitalize="none"
                iconName="mail-outline"
                error={errors.primaryClientEmail}
              />
            )}

            <CustomButton
              title={t('signUpBtn') || 'Sign Up'}
              onPress={handleRegister}
              loading={loading}
              style={styles.submitBtn}
            />
          </View>

          {/* Link to Login */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>{t('haveAccountText') || 'Already have an account?'} </Text>
            <CustomButton
              title={t('signInLink') || 'Sign In'}
              variant="link"
              onPress={() => navigation.navigate('Login')}
              style={{ paddingHorizontal: 4, height: 'auto', paddingVertical: 0 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Account Type Custom Dropdown Modal */}
      <Modal
        visible={accountTypeModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setAccountTypeModalVisible(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setAccountTypeModalVisible(false)}>
          <View style={styles.modalContent}>
            {accountTypeOptions.map((option, index) => {
              const isSelected = accountType === option.value;
              return (
                <Pressable
                  key={option.value}
                  style={[
                    styles.modalItem,
                    isSelected && styles.modalItemSelected,
                    index === accountTypeOptions.length - 1 && { borderBottomWidth: 0 }
                  ]}
                  onPress={() => {
                    setAccountType(option.value);
                    setAccountTypeModalVisible(false);
                  }}
                >
                  <Ionicons 
                    name={option.value === 'New Client Organization' ? 'business-outline' : 'person-outline'} 
                    size={20} 
                    color={isSelected ? colors.accent : colors.text} 
                    style={{ marginRight: 12 }}
                  />
                  <Text style={[
                    styles.modalItemText,
                    isSelected && styles.modalItemTextSelected
                  ]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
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
    ...Typography.h1,
    color: colors.accentDark,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  subtitle: {
    ...Typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  form: {
    marginBottom: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  col: {
    flex: 1,
  },
  fieldGroup: {
    marginBottom: Spacing.md,
  },
  dropdownLabel: {
    ...Typography.caption,
    color: colors.textMuted,
    marginBottom: Spacing.xs,
    textTransform: 'uppercase',
    fontWeight: '600',
  },
  dropdownContainer: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: Roundness.md,
    paddingHorizontal: Spacing.md,
  },
  dropdownActive: {
    borderColor: colors.accent,
    backgroundColor: colors.surfaceDark,
  },
  dropdownIcon: {
    marginRight: Spacing.sm,
  },
  dropdownText: {
    ...Typography.body,
    color: colors.text,
    flex: 1,
  },
  submitBtn: {
    marginTop: Spacing.md,
    backgroundColor: colors.accentDark,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  footerText: {
    ...Typography.body,
    color: colors.textMuted,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    width: '100%',
    overflow: 'hidden',
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalItemSelected: {
    backgroundColor: colors.accentLight,
  },
  modalItemText: {
    ...Typography.body,
    color: colors.text,
  },
  modalItemTextSelected: {
    color: colors.accentDark,
    fontWeight: '700',
  },
});

export default RegisterScreen;
