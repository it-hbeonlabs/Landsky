import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from 'react-native';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useNavigation } from '@react-navigation/native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Roundness } from '../../constants/layout';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import CustomAlert from '../../components/CustomAlert';
import CustomInput from '../../components/CustomInput';

export const ChangeSettingScreen = () => {
  const { user, updateUser, changePassword, deleteUserAccount } = useApp();
  const { t, currentLanguageName } = useTranslation();
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();

  // Modals state
  const [nameModalVisible, setNameModalVisible] = useState(false);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [phoneModalVisible, setPhoneModalVisible] = useState(false);
  const [whatsappModalVisible, setWhatsappModalVisible] = useState(false);
  const [clearCacheAlertVisible, setClearCacheAlertVisible] = useState(false);
  const [clearCacheSuccessVisible, setClearCacheSuccessVisible] = useState(false);
  const [deleteAccountAlertVisible, setDeleteAccountAlertVisible] = useState(false);
  const [deleteAccountConfirmVisible, setDeleteAccountConfirmVisible] = useState(false);
  const [usernameModalVisible, setUsernameModalVisible] = useState(false);

  // Form states
  const [tempFirstName, setTempFirstName] = useState(user?.firstName || '');
  const [tempLastName, setTempLastName] = useState(user?.lastName || '');
  const [tempPhone, setTempPhone] = useState(user?.phone || '');
  const [tempWhatsapp, setTempWhatsapp] = useState(user?.whatsapp || '');
  const [tempUsername, setTempUsername] = useState(user?.username || '');
  const [cacheSize, setCacheSize] = useState('1022.89 KB');

  // Change password state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Change phone state
  const [oldPhone, setOldPhone] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [confirmPhone, setConfirmPhone] = useState('');

  const handleUpdateName = async () => {
    if (!tempFirstName.trim()) {
      Alert.alert(t('error') || 'Error', t('firstNameRequired') || 'First name cannot be empty');
      return;
    }
    if (!tempLastName.trim()) {
      Alert.alert(t('error') || 'Error', t('lastNameRequired') || 'Last name cannot be empty');
      return;
    }
    await updateUser({ firstName: tempFirstName.trim(), lastName: tempLastName.trim() });
    setNameModalVisible(false);
    Alert.alert(t('success') || 'Success', t('profileUpdated') || 'Name updated successfully!');
  };

  const handleUpdateUsername = async () => {
    if (!tempUsername.trim()) {
      Alert.alert(t('error') || 'Error', t('usernameRequired') || 'Username cannot be empty');
      return;
    }
    await updateUser({ username: tempUsername.trim() });
    setUsernameModalVisible(false);
    Alert.alert(t('success') || 'Success', t('profileUpdated') || 'Username updated successfully!');
  };

  const handleUpdatePhone = async () => {
    if (!oldPhone || !newPhone || !confirmPhone) {
      Alert.alert(t('error') || 'Error', t('allFieldsRequired') || 'All fields are required');
      return;
    }
    if (user?.phone && oldPhone.trim() !== user.phone) {
      Alert.alert(t('error') || 'Error', t('currentPhoneIncorrect') || 'Current phone number is incorrect');
      return;
    }
    if (newPhone !== confirmPhone) {
      Alert.alert(t('error') || 'Error', t('newPhonesDoNotMatch') || 'New phone numbers do not match');
      return;
    }
    if (!/^\d{10}$/.test(newPhone.trim())) {
      Alert.alert(t('error') || 'Error', t('phoneInvalid') || 'Please enter a valid 10-digit phone number');
      return;
    }
    await updateUser({ phone: newPhone.trim() });
    setPhoneModalVisible(false);
    setOldPhone('');
    setNewPhone('');
    setConfirmPhone('');
    Alert.alert(t('success') || 'Success', t('profileUpdated') || 'Phone number updated successfully!');
  };

  const handleUpdateWhatsapp = () => {
    if (!tempWhatsapp.trim()) {
      Alert.alert(t('error') || 'Error', 'WhatsApp number cannot be empty');
      return;
    }
    const cleaned = tempWhatsapp.trim().replace(/[^0-9]/g, '');
    if (cleaned.length < 10) {
      Alert.alert(t('error') || 'Error', 'Please enter a valid phone number with country code');
      return;
    }
    updateUser({ whatsapp: cleaned });
    setWhatsappModalVisible(false);
    Alert.alert(t('success') || 'Success', 'WhatsApp linked successfully!');
  };

  const handleOpenWhatsapp = async () => {
    if (!user?.whatsapp) return;
    const url = `https://wa.me/${user.whatsapp}`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Error', 'WhatsApp is not installed on this device.');
      }
    } catch (error) {
      console.error('Failed to open WhatsApp URL:', error);
      Alert.alert('Error', 'Unable to open WhatsApp.');
    }
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      Alert.alert(t('error') || 'Error', t('allFieldsRequired') || 'All fields are required');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert(t('error') || 'Error', t('passwordsMatch') || 'Passwords do not match');
      return;
    }
    if (
      newPassword.length < 12 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword) ||
      !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(newPassword)
    ) {
      Alert.alert(
        t('error') || 'Error',
        'Password must be at least 12 characters and include uppercase, lowercase, a number, and a special character.'
      );
      return;
    }

    const result = await changePassword(oldPassword, newPassword);
    if (!result.success) {
      Alert.alert(t('error') || 'Error', result.error || 'Failed to change password');
      return;
    }
    setPasswordModalVisible(false);
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    Alert.alert(t('success') || 'Success', result.message || 'Password changed successfully!');
  };

  const handleClearCache = () => {
    setClearCacheAlertVisible(true);
  };

  const handleDeleteAccount = () => {
    setDeleteAccountAlertVisible(true);
  };

  // Memoize styles to optimize dynamic theme rendering
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header Bar */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('personalInformation')}</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Card Group 1: Name, Username, Change Password, Department */}
        <View style={styles.groupCard}>
          {/* Name Row */}
          <Pressable onPress={() => { setTempFirstName(user?.firstName || ''); setTempLastName(user?.lastName || ''); setNameModalVisible(true); }} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="card-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('name')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueText}>{user ? t(user.name) : 'N/A'}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>

          {/* Username */}
          <Pressable onPress={() => { setTempUsername(user?.username || ''); setUsernameModalVisible(true); }} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="person-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('username')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueText}>{user?.username || 'N/A'}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>

          {/* Change Password */}
          <Pressable onPress={() => setPasswordModalVisible(true)} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('changePassword')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>

          {/* User Type */}
          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('userType') || 'User Type'}</Text>
            </View>
            <View style={styles.badgeContainer}>
              <Text style={styles.badgeText}>{t(user?.role || 'Installer')}</Text>
            </View>
          </View>
        </View>

        {/* Card Group 2: Phone, Email, WhatsApp */}
        <View style={styles.groupCard}>
          {/* Phone Number */}
          <Pressable onPress={() => { setOldPhone(''); setNewPhone(''); setConfirmPhone(''); setPhoneModalVisible(true); }} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="call-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('phone')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueText}>{user?.phone ? user.phone : ''}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>

          {/* Email */}
          <View style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="mail-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('email')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueTextReadOnly}>{user?.email || 'N/A'}</Text>
            </View>
          </View>

          {/* WhatsApp section commented out
          <Pressable onPress={() => { setTempWhatsapp(user?.whatsapp || ''); setWhatsappModalVisible(true); }} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="logo-whatsapp" size={18} color="#25D366" style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('whatsapp')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueText}>{user?.whatsapp ? `+${user.whatsapp}` : t('Unbound')}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>
          */}
        </View>

        {/* Card Group 3: Language, Clear Cache, Account Cancellation */}
        <View style={styles.groupCard}>
          {/* Language Selector */}
          <Pressable onPress={() => navigation.navigate('Language')} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="globe-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('language')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueText}>{currentLanguageName}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>

          {/* Clear Cache */}
          <Pressable onPress={handleClearCache} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Ionicons name="trash-outline" size={18} color={colors.textMuted} style={styles.rowIcon} />
              <Text style={styles.rowLabel}>{t('clearCache')}</Text>
            </View>
            <View style={styles.rowRight}>
              <Text style={styles.rowValueText}>{cacheSize}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
            </View>
          </Pressable>

          {/* Account Cancellation */}
          <Pressable onPress={handleDeleteAccount} style={styles.rowItem}>
            <View style={styles.rowLeft}>
              <Feather name="power" size={18} color={colors.danger} style={styles.rowIcon} />
              <Text style={[styles.rowLabel, { color: colors.danger }]}>{t('accountCancellation')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>
        </View>
      </ScrollView>

      {/* Edit Username Modal */}
      <Modal visible={usernameModalVisible} transparent={true} animationType="fade" onRequestClose={() => setUsernameModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('editUsername') || 'Edit Username'}</Text>
            <TextInput
              value={tempUsername}
              onChangeText={setTempUsername}
              placeholder={t('usernamePlaceholder') || 'Enter new username'}
              placeholderTextColor={colors.textDark}
              style={styles.modalInput}
              autoCapitalize="none"
              autoComplete="off"
              importantForAutofill="no"
              autoFocus
            />
            <View style={styles.modalButtons}>
              <Pressable onPress={() => setUsernameModalVisible(false)} style={[styles.modalBtn, styles.modalBtnCancel]}>
                <Text style={styles.modalBtnCancelText}>{t('cancel')}</Text>
              </Pressable>
              <Pressable onPress={handleUpdateUsername} style={[styles.modalBtn, styles.modalBtnSave]}>
                <Text style={styles.modalBtnSaveText}>{t('save')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Name Modal */}
      <Modal visible={nameModalVisible} transparent={true} animationType="fade" onRequestClose={() => setNameModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('Edit Name')}</Text>
            <TextInput
              value={tempFirstName}
              onChangeText={setTempFirstName}
              placeholder={t('firstNamePlaceholder') || 'First Name'}
              placeholderTextColor={colors.textDark}
              style={styles.modalInput}
              autoComplete="off"
              importantForAutofill="no"
              autoFocus
            />
            <TextInput
              value={tempLastName}
              onChangeText={setTempLastName}
              placeholder={t('lastNamePlaceholder') || 'Last Name'}
              placeholderTextColor={colors.textDark}
              style={styles.modalInput}
              autoComplete="off"
              importantForAutofill="no"
            />
            <View style={styles.modalButtons}>
              <Pressable onPress={() => setNameModalVisible(false)} style={[styles.modalBtn, styles.modalBtnCancel]}>
                <Text style={styles.modalBtnCancelText}>{t('cancel')}</Text>
              </Pressable>
              <Pressable onPress={handleUpdateName} style={[styles.modalBtn, styles.modalBtnSave]}>
                <Text style={styles.modalBtnSaveText}>{t('save')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Phone Modal */}
      <Modal visible={phoneModalVisible} transparent={true} animationType="fade" onRequestClose={() => setPhoneModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('phone') || 'Edit Phone'}</Text>
            <CustomInput
              value={oldPhone}
              onChangeText={setOldPhone}
              placeholder={t('currentPhone')}
              keyboardType="phone-pad"
              iconName="call-outline"
            />
            <CustomInput
              value={newPhone}
              onChangeText={setNewPhone}
              placeholder={t('newPhone')}
              keyboardType="phone-pad"
              iconName="call-outline"
            />
            <CustomInput
              value={confirmPhone}
              onChangeText={setConfirmPhone}
              placeholder={t('confirmNewPhone')}
              keyboardType="phone-pad"
              iconName="call-outline"
            />
            <View style={styles.modalButtons}>
              <Pressable onPress={() => setPhoneModalVisible(false)} style={[styles.modalBtn, styles.modalBtnCancel]}>
                <Text style={styles.modalBtnCancelText}>{t('cancel')}</Text>
              </Pressable>
              <Pressable onPress={handleUpdatePhone} style={[styles.modalBtn, styles.modalBtnSave]}>
                <Text style={styles.modalBtnSaveText}>{t('save')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* WhatsApp Binding Modal commented out
      <Modal visible={whatsappModalVisible} transparent={true} animationType="fade" onRequestClose={() => setWhatsappModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('whatsappSettings') || 'WhatsApp Settings'}</Text>
            
            <TextInput
              value={tempWhatsapp}
              onChangeText={setTempWhatsapp}
              placeholder={t('enterWhatsappNumber') || 'Enter phone with country code'}
              placeholderTextColor={colors.textDark}
              keyboardType="phone-pad"
              style={styles.modalInput}
              autoFocus
            />

            {user?.whatsapp ? (
              <Pressable 
                onPress={handleOpenWhatsapp}
                style={styles.whatsappChatBtn}
              >
                <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.whatsappChatBtnText}>{t('chatOnWhatsapp')}</Text>
              </Pressable>
            ) : null}

            <View style={styles.modalButtons}>
              <Pressable onPress={() => setWhatsappModalVisible(false)} style={[styles.modalBtn, styles.modalBtnCancel]}>
                <Text style={styles.modalBtnCancelText}>{t('cancel')}</Text>
              </Pressable>
              <Pressable onPress={handleUpdateWhatsapp} style={[styles.modalBtn, styles.modalBtnSave]}>
                <Text style={styles.modalBtnSaveText}>{t('save')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      */}

      {/* Change Password Modal */}
      <Modal visible={passwordModalVisible} transparent={true} animationType="fade" onRequestClose={() => setPasswordModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('changePassword')}</Text>
            <CustomInput
              value={oldPassword}
              onChangeText={setOldPassword}
              placeholder={t('currentPassword') || 'Current Password'}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              iconName="lock-closed-outline"
            />
            <CustomInput
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder={t('newPassword') || 'New Password (min 12 chars)'}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              iconName="lock-closed-outline"
            />
            <CustomInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder={t('confirmNewPassword') || 'Confirm New Password'}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              iconName="lock-closed-outline"
            />
            <View style={styles.modalButtons}>
              <Pressable onPress={() => setPasswordModalVisible(false)} style={[styles.modalBtn, styles.modalBtnCancel]}>
                <Text style={styles.modalBtnCancelText}>{t('cancel')}</Text>
              </Pressable>
              <Pressable onPress={handleChangePassword} style={[styles.modalBtn, styles.modalBtnSave]}>
                <Text style={styles.modalBtnSaveText}>{t('save')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Clear Cache Alert */}
      <CustomAlert
        visible={clearCacheAlertVisible}
        title={t('clearCache') || 'Clear Cache'}
        message={t('Are you sure you want to clear the app cache?')}
        buttons={[
          {
            text: t('cancel') || 'Cancel',
            style: 'cancel',
            onPress: () => setClearCacheAlertVisible(false),
          },
          {
            text: t('clearCache') || 'Clear',
            style: 'destructive',
            onPress: () => {
              setClearCacheAlertVisible(false);
              setCacheSize('0.00 KB');
              setTimeout(() => {
                setClearCacheSuccessVisible(true);
              }, 300);
            },
          },
        ]}
        onRequestClose={() => setClearCacheAlertVisible(false)}
      />

      {/* Clear Cache Success Alert */}
      <CustomAlert
        visible={clearCacheSuccessVisible}
        title={t('success') || 'Success'}
        message="Cache cleared successfully!"
        buttons={[
          {
            text: t('ok') || 'OK',
            onPress: () => setClearCacheSuccessVisible(false),
          },
        ]}
        onRequestClose={() => setClearCacheSuccessVisible(false)}
      />

      {/* Delete Account Alert */}
      <CustomAlert
        visible={deleteAccountAlertVisible}
        title={t('deleteTitle') || 'Delete Account'}
        message={t('deleteWarn') || 'Warning: This action is permanent. All your local registration information will be erased.'}
        buttons={[
          {
            text: t('cancel') || 'Cancel',
            style: 'cancel',
            onPress: () => setDeleteAccountAlertVisible(false),
          },
          {
            text: t('deleteTitle') || 'Delete',
            style: 'destructive',
            onPress: () => {
              setDeleteAccountAlertVisible(false);
              setTimeout(() => {
                setDeleteAccountConfirmVisible(true);
              }, 300);
            },
          },
        ]}
        onRequestClose={() => setDeleteAccountAlertVisible(false)}
      />

      {/* Delete Account Confirmation Alert */}
      <CustomAlert
        visible={deleteAccountConfirmVisible}
        title={t('deleteConfirmTitle') || 'Confirm Deletion'}
        message={t('deleteConfirmDesc') || 'Are you absolutely sure? This cannot be undone.'}
        buttons={[
          {
            text: t('cancel') || 'Cancel',
            style: 'cancel',
            onPress: () => setDeleteAccountConfirmVisible(false),
          },
          {
            text: t('deletePermanentlyBtn') || 'Yes, Delete Permanently',
            style: 'destructive',
            onPress: () => {
              setDeleteAccountConfirmVisible(false);
              deleteUserAccount(user?.username);
            },
          },
        ]}
        onRequestClose={() => setDeleteAccountConfirmVisible(false)}
      />
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark) => {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.primary,
    },
    header: {
      height: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.md,
      backgroundColor: colors.primary,
    },
    backButton: {
      padding: Spacing.xs,
      justifyContent: 'center',
      alignItems: 'center',
      width: 40,
      height: 40,
    },
    headerTitle: {
      ...Typography.h3,
      color: colors.text,
      fontWeight: '800',
    },
    scrollContent: {
      padding: Spacing.md,
      paddingBottom: Spacing.xl * 2,
    },
    groupCard: {
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      borderWidth: 1.2,
      borderColor: colors.border,
      paddingHorizontal: Spacing.md,
      marginBottom: Spacing.md,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 2,
    },
    rowItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: Spacing.md + 2,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    rowIcon: {
      marginRight: Spacing.md,
    },
    rowLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    rowRight: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    rowValueText: {
      fontSize: 14,
      color: colors.textMuted,
      marginRight: 6,
      fontWeight: '500',
    },
    rowValueTextReadOnly: {
      fontSize: 14,
      color: colors.textDark,
      fontWeight: '500',
    },
    badgeContainer: {
      backgroundColor: colors.surfaceDark,
      borderRadius: Roundness.sm,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    badgeText: {
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '700',
    },
    // Modals
    modalOverlay: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      padding: Spacing.lg,
    },
    modalContent: {
      width: '90%',
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      padding: Spacing.lg,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 20,
      elevation: 10,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
      marginBottom: Spacing.md,
      textAlign: 'center',
    },
    modalInput: {
      height: 48,
      borderColor: colors.border,
      borderWidth: 1.5,
      borderRadius: Roundness.md,
      paddingHorizontal: Spacing.md,
      color: colors.text,
      backgroundColor: colors.surfaceDark,
      marginBottom: Spacing.md,
    },
    whatsappChatBtn: {
      flexDirection: 'row',
      backgroundColor: '#25D366',
      height: 44,
      borderRadius: Roundness.md,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: Spacing.md,
    },
    whatsappChatBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 14,
    },
    modalButtons: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    modalBtn: {
      flex: 1,
      height: 44,
      borderRadius: Roundness.md,
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalBtnCancel: {
      marginRight: Spacing.sm,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    modalBtnCancelText: {
      color: colors.textMuted,
      fontWeight: '700',
    },
    modalBtnSave: {
      marginLeft: Spacing.sm,
      backgroundColor: colors.accent,
    },
    modalBtnSaveText: {
      color: '#FFFFFF',
      fontWeight: '700',
    },
  });
};

export default ChangeSettingScreen;
