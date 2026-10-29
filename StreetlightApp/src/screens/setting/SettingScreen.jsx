import React, { useState } from 'react';
import { Ionicons, Entypo } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  Modal,
  Switch,
  Platform,
  TextInput,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useNavigation } from '@react-navigation/native';
import { Roundness } from '../../constants/layout';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import CustomAlert from '../../components/CustomAlert';

import { apiSetDelay } from '../../services/api';

const DEFAULT_AVATAR = require('../../../assets/Profile.jpeg');

export const ProfileScreen = () => {
  const { user, logout, updateUser } = useApp();
  const { t } = useTranslation();
  const { isDark, colors, setThemeMode } = useTheme();
  const navigation = useNavigation();

  // State for modals
  const [softwareModalVisible, setSoftwareModalVisible] = useState(false);
  const [customerServiceModalVisible, setCustomerServiceModalVisible] = useState(false);
  const [helpCenterModalVisible, setHelpCenterModalVisible] = useState(false);
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);
  const [termsModalVisible, setTermsModalVisible] = useState(false);
  const [comingSoonAlertVisible, setComingSoonAlertVisible] = useState(false);
  const [telemetryModalVisible, setTelemetryModalVisible] = useState(false);
  const [delayModalVisible, setDelayModalVisible] = useState(false);
  const [delayValue, setDelayValue] = useState('20');
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  const handleBroadcastDelay = async () => {
    const seconds = parseInt(delayValue, 10);
    if (!seconds || seconds < 2) {
      Alert.alert('Error', 'Delay must be at least 2 seconds.');
      return;
    }

    setIsBroadcasting(true);
    try {
      const result = await apiSetDelay(seconds);
      if (result.success) {
        Alert.alert('Success', result.message || `Broadcast delay of ${seconds}s sent to all lights.`);
      } else {
        Alert.alert('Error', result.error || 'Failed to set delay.');
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to broadcast delay command.');
    } finally {
      setIsBroadcasting(false);
      setDelayModalVisible(false);
    }
  };

  const handleClearTelemetry = () => {
    setTelemetryModalVisible(true);
  };

  const confirmClearTelemetry = async () => {
    try {
      await AsyncStorage.removeItem('telemetryHistory');
      setTelemetryModalVisible(false);
      Alert.alert(t('success', { defaultValue: 'Success' }), t('telemetryCleared', { defaultValue: 'Telemetry history cleared.' }));
    } catch (err) {
      setTelemetryModalVisible(false);
      Alert.alert(t('error', { defaultValue: 'Error' }), 'Failed to clear telemetry history.');
    }
  };

  const handleEditAvatar = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          t('permissionDenied') || 'Permission Denied',
          t('permissionMessage') || 'Sorry, we need camera roll permissions to change your profile image.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        updateUser({ avatar: result.assets[0].uri });
      }
    } catch (error) {
      console.error('Failed to pick image:', error);
      Alert.alert(t('error') || 'Error', t('imagePickError') || 'An error occurred while picking the image.');
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t('logoutTitle') || 'Log Out',
      t('logoutConfirm') || 'Are you sure you want to log out of your current session?',
      [
        { text: t('cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('logout') || 'Log Out',
          onPress: () => logout(),
          style: 'destructive',
        },
      ],
      { cancelable: true }
    );
  };

  const displayName = user ? user.name : 'N/A';
  const usernameText = user?.username ? `@${user.username}` : 'N/A';

  // Memoize styles to optimize dynamic theme rendering
  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.surface} />

      {/* Header - Previous Design */}
      <View style={styles.header}>
        <View style={{ width: 40 }} />
        <Text style={styles.headerTitle}>{t('profileSettings')}</Text>
        <Pressable 
          onPress={() => navigation.navigate('ChangeSetting')} 
          style={({ pressed }) => [
            styles.editButton,
            pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }
          ]}
        >
          <Ionicons name="create-outline" size={24} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* User Profile Section - Previous Design */}
        <View style={styles.profileHeaderSection}>
          <Pressable onPress={handleEditAvatar} style={styles.avatarWrapper}>
            <View style={styles.avatarBorder}>
              <View style={styles.avatarContainer}>
                <Image
                  source={user?.avatar ? { uri: user.avatar } : DEFAULT_AVATAR}
                  style={styles.avatarImage}
                />
              </View>
            </View>
            <View style={[styles.avatarEditBadge, { backgroundColor: colors.accent }]}>
              <Ionicons name="camera" size={14} color="#FFFFFF" />
            </View>
          </Pressable>

          <Text style={styles.userName}>{t(displayName)}</Text>
          <Text style={styles.userTag}>{usernameText}</Text>

          <View style={styles.badge}>
            <Ionicons name="shield-checkmark" size={14} color={colors.accentDark} style={{ marginRight: 4 }} />
            <Text style={styles.badgeText}>{t(user?.role || 'Installer')}</Text>
          </View>
        </View>

        {/* Setting Menu Card - Replaces original User Information InfoCard */}
        <Text style={styles.sectionTitle}>{t('settings')}</Text>

        <View style={styles.menuCard}>
          {/* Dark Mode Switch */}
          <View style={styles.menuItem}>
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(156, 39, 176, 0.12)' }]}>
                <Ionicons name="moon-outline" size={18} color="#9C27B0" />
              </View>
              <Text style={styles.menuItemText}>{t('darkMode')}</Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={(value) => setThemeMode(value ? 'dark' : 'light')}
              trackColor={{ false: '#787880', true: colors.accent }}
              thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
            />
          </View>

          {/* Notifications Setting */}
          <Pressable 
            onPress={() => setComingSoonAlertVisible(true)}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(33, 150, 243, 0.12)' }]}>
                <Ionicons name="notifications-outline" size={18} color="#2196F3" />
              </View>
              <Text style={styles.menuItemText}>{t('notifications')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Global Light Settings */}
          <Pressable 
            onPress={() => setDelayModalVisible(true)}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(0, 188, 212, 0.12)' }]}>
                <Ionicons name="time-outline" size={18} color="#00BCD4" />
              </View>
              <Text style={styles.menuItemText}>{t('globalLightSettings', { defaultValue: 'Global Light Settings' })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Data & History */}
          <Pressable 
            onPress={handleClearTelemetry}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(0, 188, 212, 0.12)' }]}>
                <Ionicons name="server-outline" size={18} color="#00BCD4" />
              </View>
              <Text style={styles.menuItemText}>{t('dataAndHistory', { defaultValue: 'Data & History' })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Software Information */}
          <Pressable 
            onPress={() => setSoftwareModalVisible(true)}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(255, 152, 0, 0.12)' }]}>
                <Entypo name="info" size={18} color="#FF9800" />
              </View>
              <Text style={styles.menuItemText}>{t('softwareInfo')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Help Center */}
          <Pressable 
            onPress={() => setHelpCenterModalVisible(true)}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(251, 192, 45, 0.12)' }]}>
                <Ionicons name="help-circle-outline" size={18} color="#FBC02D" />
              </View>
              <Text style={styles.menuItemText}>{t('helpCenter')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Customer Service */}
          <Pressable 
            onPress={() => setCustomerServiceModalVisible(true)}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(0, 176, 96, 0.12)' }]}>
                <Ionicons name="headset-outline" size={18} color="#00B060" />
              </View>
              <Text style={styles.menuItemText}>{t('customerService')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Privacy Policy */}
          <Pressable 
            onPress={() => setPrivacyModalVisible(true)}
            style={({ pressed }) => [styles.menuItem, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(233, 30, 99, 0.12)' }]}>
                <Ionicons name="shield-checkmark-outline" size={18} color="#E91E63" />
              </View>
              <Text style={styles.menuItemText}>{t('privacyPolicy')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>

          {/* Terms & Conditions */}
          <Pressable 
            onPress={() => setTermsModalVisible(true)}
            style={({ pressed }) => [styles.menuItem, { borderBottomWidth: 0, paddingBottom: 0 }, pressed && styles.menuItemPressed]}
          >
            <View style={styles.menuItemLeft}>
              <View style={[styles.menuIconCircle, { backgroundColor: 'rgba(96, 125, 139, 0.12)' }]}>
                <Ionicons name="reader-outline" size={18} color="#607D8B" />
              </View>
              <Text style={styles.menuItemText}>{t('termsConditions')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textDark} />
          </Pressable>
        </View>

        {/* Log Out Button - Previous Design */}
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => [
            styles.logoutBtn,
            pressed && styles.logoutBtnPressed,
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
          <Text style={styles.logoutBtnText}>{t('logout')}</Text>
        </Pressable>

      </ScrollView>

      {/* Software Info Modal */}
      <Modal visible={softwareModalVisible} transparent={true} animationType="fade" onRequestClose={() => setSoftwareModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('softwareInfoTitle')}</Text>
              <Pressable onPress={() => setSoftwareModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.modalBody}>
              <Ionicons name="pulse" size={60} color={colors.accent} style={{ alignSelf: 'center', marginBottom: Spacing.md }} />
              <Text style={styles.appTitleText}>LandSky Streetlight</Text>
              <Text style={styles.versionText}>Version 1.0.2 (Build 260616)</Text>
              <Text style={styles.descriptionText}>
                {t('softwareInfoDesc')}
              </Text>
              <Text style={styles.copyrightText}>{t('softwareInfoCopyright')}</Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* Customer Service Modal */}
      <Modal visible={customerServiceModalVisible} transparent={true} animationType="fade" onRequestClose={() => setCustomerServiceModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('customerServiceTitle')}</Text>
              <Pressable onPress={() => setCustomerServiceModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.supportSubtitle}>{t('contactSupport')}</Text>
            
              <View style={styles.supportRow}>
                <Ionicons name="call" size={20} color={colors.accent} />
                <Text style={styles.supportText}>(+91) 9876543210</Text>
              </View>
              <View style={styles.supportRow}>
                <Ionicons name="mail" size={20} color={colors.accent} />
                <Text style={styles.supportText}>support@hbeonlabs.com</Text>
              </View>
              <View style={styles.supportRow}>
                <Ionicons name="time" size={20} color={colors.accent} />
                <Text style={styles.supportText}>Mon - Sat: 9:00 AM - 6:00 PM</Text>
              </View>

              <Pressable 
                onPress={() => {
                  setCustomerServiceModalVisible(false);
                  Alert.alert('Calling Support', 'Connecting call to Customer Service Hotline...');
                }} 
                style={styles.actionBtn}
              >
                <Text style={styles.actionBtnText}>{t('callHotline')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Help Center Modal */}
      <Modal visible={helpCenterModalVisible} transparent={true} animationType="fade" onRequestClose={() => setHelpCenterModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('helpCenterTitle')}</Text>
              <Pressable onPress={() => setHelpCenterModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScrollBody}>
              <Text style={styles.supportSubtitle}>{t('faqTitle')}</Text>
              
              <Text style={styles.faqQuestion}>{t('faq1Q')}</Text>
              <Text style={styles.faqAnswer}>
                {t('faq1A')}
              </Text>

              <Text style={styles.faqQuestion}>{t('faq2Q')}</Text>
              <Text style={styles.faqAnswer}>
                {t('faq2A')}
              </Text>

              <Text style={styles.faqQuestion}>{t('faq3Q')}</Text>
              <Text style={styles.faqAnswer}>
                {t('faq3A')}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Privacy Policy Modal */}
      <Modal visible={privacyModalVisible} transparent={true} animationType="fade" onRequestClose={() => setPrivacyModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('privacyPolicyTitle')}</Text>
              <Pressable onPress={() => setPrivacyModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScrollBody}>
              <Text style={styles.policyText}>
                {t('privacyPolicyText')}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Terms & Conditions Modal */}
      <Modal visible={termsModalVisible} transparent={true} animationType="fade" onRequestClose={() => setTermsModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('termsConditionsTitle')}</Text>
              <Pressable onPress={() => setTermsModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScrollBody}>
              <Text style={styles.policyText}>
                {t('termsConditionsText')}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Coming Soon Alert */}
      <CustomAlert
        visible={comingSoonAlertVisible}
        title={t('Coming Soon')}
        message={t("Notification Setting Screen will coming soon.")}
        buttons={[
          {
            text: t('ok') || 'OK',
            onPress: () => setComingSoonAlertVisible(false),
          },
        ]}
        onRequestClose={() => setComingSoonAlertVisible(false)}
      />

      {/* Global Light Settings Modal */}
      <Modal
        visible={delayModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDelayModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('globalLightSettings', { defaultValue: 'Global Light Settings' })}</Text>
              <Pressable onPress={() => setDelayModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalText}>
                {t('delayDesc', { defaultValue: 'Set a transmission delay parameter for all lights in the network.' })}
              </Text>

              <Text style={[styles.inputLabel, { marginTop: Spacing.md }]}>
                {t('delaySeconds', { defaultValue: 'DELAY (SECONDS)' })}
              </Text>
              <View style={styles.inputContainer}>
                <TextInput
                  value={delayValue}
                  onChangeText={setDelayValue}
                  keyboardType="numeric"
                  style={styles.textInput}
                  placeholder="20"
                  placeholderTextColor={colors.textDark}
                />
              </View>
              <Text style={styles.inputHint}>
                {t('minDelayHint', { defaultValue: 'Minimum value: 20s (Converted to 20000ms for transmission)' })}
              </Text>

              <Pressable 
                onPress={handleBroadcastDelay} 
                disabled={isBroadcasting}
                style={({ pressed }) => [
                  styles.actionBtn,
                  pressed && { opacity: 0.8 },
                  isBroadcasting && { opacity: 0.5 },
                  { backgroundColor: '#00BCD4', flexDirection: 'row' }
                ]}
              >
                <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.actionBtnText}>
                  {isBroadcasting ? (t('broadcasting', { defaultValue: 'Broadcasting...' })) : (t('broadcastToAll', { defaultValue: 'Broadcast to All' }))}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Clear Telemetry History Modal */}
      <Modal
        visible={telemetryModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTelemetryModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('clearTelemetryHistory', { defaultValue: 'Clear Telemetry History' })}</Text>
              <Pressable onPress={() => setTelemetryModalVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.descriptionText}>
                {t('clearTelemetryWarning', { defaultValue: 'Telemetry history is stored locally and used to render analytics charts. Clearing it will reset all historical trend data.' })}
              </Text>
              
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: Spacing.lg }}>
                <Pressable onPress={() => setTelemetryModalVisible(false)} style={{ padding: Spacing.md, marginRight: Spacing.sm }}>
                  <Text style={{ color: colors.accent, fontWeight: '700' }}>{t('cancel', { defaultValue: 'Cancel' })}</Text>
                </Pressable>
                <Pressable onPress={confirmClearTelemetry} style={{ padding: Spacing.md }}>
                  <Text style={{ color: colors.danger, fontWeight: '700' }}>{t('clear', { defaultValue: 'Clear' })}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>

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
      borderBottomWidth: 0,
    },
    editButton: {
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
      letterSpacing: 0.5,
    },
    scrollContent: {
      padding: Spacing.lg,
      paddingBottom: Spacing.xl * 2,
    },
    profileHeaderSection: {
      alignItems: 'center',
      marginBottom: Spacing.lg,
      paddingVertical: Spacing.md,
    },
    avatarWrapper: {
      position: 'relative',
      marginBottom: Spacing.md,
    },
    avatarBorder: {
      width: 100,
      height: 100,
      borderRadius: 50,
      borderWidth: 2,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    avatarEditBadge: {
      position: 'absolute',
      bottom: 2,
      right: 2,
      width: 28,
      height: 28,
      borderRadius: 14,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: '#FFFFFF',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 3,
      elevation: 3,
    },
    avatarContainer: {
      width: 90,
      height: 90,
      borderRadius: 45,
      backgroundColor: '#E0E0E0',
      overflow: 'hidden',
    },
    avatarImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    userName: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    userTag: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: '600',
      marginTop: 2,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceDark,
      borderRadius: Roundness.round,
      paddingHorizontal: 12,
      paddingVertical: 4,
      marginTop: Spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    badgeText: {
      fontSize: 11,
      color: colors.text,
      fontWeight: '700',
    },
    sectionTitle: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 1.5,
      marginBottom: Spacing.md,
    },
    menuCard: {
      backgroundColor: colors.surface,
      borderRadius: Roundness.lg,
      borderWidth: 1.2,
      borderColor: colors.border,
      padding: Spacing.md,
      marginBottom: Spacing.xl,
      shadowColor: colors.cardShadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 8,
      elevation: 2,
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 12, // generously spaced vertical padding
      borderBottomWidth: 0, // NO inner borders as requested!
    },
    menuIconCircle: {
      width: 36,
      height: 36,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: Spacing.md,
    },
    menuItemPressed: {
      opacity: 0.7,
    },
    menuItemLeft: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    menuIcon: {
      marginRight: Spacing.md,
    },
    menuItemText: {
      fontSize: 14,
      color: colors.text,
      fontWeight: '700',
    },
    menuItemRight: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    menuItemValue: {
      fontSize: 14,
      color: colors.textMuted,
      marginRight: 6,
      fontWeight: '500',
    },
    logoutBtn: {
      flexDirection: 'row',
      height: 48,
      borderRadius: Roundness.md,
      backgroundColor: colors.danger,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: colors.danger,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 6,
      elevation: 4,
      marginBottom: Spacing.xl,
    },
    logoutBtnPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.98 }],
    },
    logoutBtnText: {
      fontSize: 14,
      color: '#FFFFFF',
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
      maxHeight: '80%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
      shadowRadius: 20,
      elevation: 10,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingBottom: Spacing.sm,
      marginBottom: Spacing.md,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    modalBody: {
      paddingVertical: Spacing.md,
    },
    modalScrollBody: {
      paddingVertical: Spacing.sm,
      maxHeight: 300,
    },
    appTitleText: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
      textAlign: 'center',
      marginBottom: 2,
    },
    versionText: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: Spacing.md,
      fontWeight: '600',
    },
    descriptionText: {
      fontSize: 14,
      color: colors.text,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: Spacing.lg,
    },
    copyrightText: {
      fontSize: 11,
      color: colors.textDark,
      textAlign: 'center',
    },
    supportSubtitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      marginBottom: Spacing.md,
    },
    supportRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: Spacing.md,
    },
    supportText: {
      fontSize: 14,
      color: colors.text,
      marginLeft: Spacing.md,
      fontWeight: '600',
    },
    actionBtn: {
      backgroundColor: colors.accent,
      height: 48,
      borderRadius: Roundness.md,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: Spacing.md,
    },
    actionBtnText: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 14,
    },
    faqQuestion: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
      marginTop: Spacing.sm,
    },
    faqAnswer: {
      fontSize: 13,
      color: colors.textMuted,
      lineHeight: 18,
      marginBottom: Spacing.md,
      marginTop: 2,
    },
    policyText: {
      fontSize: 13,
      color: colors.text,
      lineHeight: 20,
      textAlign: 'justify',
    },
    modalText: {
      fontSize: 14,
      color: colors.text,
      marginBottom: Spacing.md,
      lineHeight: 20,
    },
    inputLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      marginBottom: Spacing.xs,
      letterSpacing: 1,
    },
    inputContainer: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Roundness.sm,
      backgroundColor: colors.surfaceDark,
      marginBottom: Spacing.xs,
    },
    textInput: {
      color: colors.text,
      fontSize: 14,
      padding: Spacing.sm,
      height: 48,
    },
    inputHint: {
      fontSize: 11,
      color: colors.textDark,
      marginBottom: Spacing.lg,
    },
  });
};

export default ProfileScreen;
