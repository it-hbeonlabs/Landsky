import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useMemo } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Roundness } from '../../constants/layout';
import { Spacing } from '../../constants/spacing';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { Typography } from '../../constants/typography';

// Custom Scaled Streetlight Icon Component
const LargeStreetlightIcon = ({ isOn = true, bgColor }) => {
  const { colors } = useTheme();
  const bulbColor = isOn ? '#FFD54F' : '#94A3B8';
  const resolvedBg = bgColor || colors.surfaceDark;
  
  const styles = getStyles(colors);
  return (
    <View style={[styles.largeIconContainer, { backgroundColor: resolvedBg }]}>
      <View style={styles.largePoleGraphic}>
        <View style={styles.largeMainPoleBar} />
        <View style={styles.largePoleArm} />
        <View style={styles.largeLampHead} />
        <View style={[styles.largeGlowingBulb, { backgroundColor: bulbColor }]} />
      </View>
    </View>
  );
};

// Custom Scaled Gateway Icon Component
const LargeGatewayIcon = ({ isOn = true, bgColor }) => {
  const { colors } = useTheme();
  const indicatorColor = isOn ? '#4CAF50' : '#94A3B8';
  const resolvedBg = bgColor || colors.surfaceDark;

  const styles = getStyles(colors);
  return (
    <View style={[styles.largeIconContainer, { backgroundColor: resolvedBg }]}>
      <View style={styles.largeGatewayGraphic}>
        <View style={styles.largeGatewayBody} />
        <View style={styles.largeGatewayAntenna} />
        <View style={styles.largeLedRow}>
          <View style={[styles.largeLedDot, { backgroundColor: indicatorColor }]} />
          <View style={[styles.largeLedDot, { backgroundColor: '#94A3B8' }]} />
        </View>
      </View>
    </View>
  );
};

export const InstallerDashboardScreen = () => {
  const { user, notifications } = useApp();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { colors, isDark } = useTheme();

  const styles = getStyles(colors);

  // Check for unread notifications
  const hasUnreadNotifications = useMemo(() => {
    return notifications.some(n => !n.read);
  }, [notifications]);

  const handleNotificationPress = () => {
    navigation.navigate('Notifications');
  };

  // Determine greeting based on current time
  const getGreeting = () => {
    const hrs = new Date().getHours();
    if (hrs < 12) return t('goodMorning');
    if (hrs < 17) return t('goodAfternoon');
    return t('goodEvening');
  };

  const displayName = user ? user.name : t('installer');

  return (
    <View style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.primary} />

      {/* Clean Light Header Block */}
      <View style={styles.cleanHeader}>
        <View style={styles.headerLeft}>
          <Image
            source={user?.avatar ? { uri: user.avatar } : require('../../../assets/Profile.jpeg')}
            style={styles.headerAvatar}
          />
          <View>
            <Text style={styles.greetingText}>{getGreeting()}</Text>
            <Text style={styles.usernameText}>{t(displayName)}</Text>
          </View>
        </View>
        <Pressable 
          onPress={handleNotificationPress} 
          style={({ pressed }) => [
            styles.notificationCircle,
            pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }
          ]}
        >
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
          {hasUnreadNotifications && <View style={styles.badgeDot} />}
        </Pressable>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <View style={styles.instructionSection}>
          <Text style={styles.instructionTitle}>{t('installerWorkspace', { defaultValue: 'Installer Workspace' })}</Text>
          <Text style={styles.instructionText}>
            {t('selectDeviceToInstall', { defaultValue: 'Select a device category below to scan its QR code and add it to the network.' })}
          </Text>
        </View>

        <View style={styles.actionsContainer}>
          {/* Add Gateway Card */}
          <Pressable
            onPress={() => navigation.navigate('Scanner', { mode: 'gateway' })}
            style={({ pressed }) => [
              styles.actionCard,
              pressed && styles.actionCardPressed,
            ]}
          >
            <LargeGatewayIcon isOn={true} bgColor={colors.successBg} />
            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>{t('addGateway')}</Text>
              <Text style={styles.actionDesc}>
                {t('scanGatewayDesc', { defaultValue: 'Install and configure a new master gateway controller.' })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color={colors.textMuted} style={styles.actionChevron} />
          </Pressable>

          {/* Add Streetlight Card */}
          <Pressable
            onPress={() => navigation.navigate('Scanner', { mode: 'streetlight' })}
            style={({ pressed }) => [
              styles.actionCard,
              pressed && styles.actionCardPressed,
            ]}
          >
            <LargeStreetlightIcon isOn={true} bgColor={colors.surfaceDark} />
            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>{t('addLight')}</Text>
              <Text style={styles.actionDesc}>
                {t('scanStreetlightDesc', { defaultValue: 'Deploy a new smart streetlight and link it to a gateway.' })}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color={colors.textMuted} style={styles.actionChevron} />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  cleanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: 54,
    paddingBottom: Spacing.md,
    backgroundColor: colors.primary,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  headerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  greetingText: {
    fontSize: 14,
    color: colors.textMuted,
    fontWeight: '600',
  },
  usernameText: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
    marginTop: 2,
  },
  notificationCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceDark,
    borderWidth: 1.2,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  badgeDot: {
    position: 'absolute',
    top: 10,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  scrollContent: {
    paddingTop: Spacing.sm,
    paddingBottom: 160,
  },
  instructionSection: {
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.xl,
    marginTop: Spacing.sm,
  },
  instructionTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
    marginBottom: Spacing.xs,
  },
  instructionText: {
    ...Typography.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  actionsContainer: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  actionCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: Roundness.xl,
    padding: Spacing.lg,
    borderWidth: 1.2,
    borderColor: colors.border,
    alignItems: 'center',
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
  },
  actionCardPressed: {
    backgroundColor: colors.surfaceDark,
    borderColor: colors.accent,
    transform: [{ scale: 0.98 }],
  },
  largeIconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginRight: Spacing.md,
  },
  actionTextContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  actionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 4,
  },
  actionDesc: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 18,
  },
  actionChevron: {
    marginLeft: Spacing.sm,
  },
  
  // Custom scaled graphics styling - upscaled for the large cards
  largePoleGraphic: {
    width: 32,
    height: 40,
    position: 'relative',
  },
  largeMainPoleBar: {
    width: 3,
    height: 30,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    left: 8,
    bottom: 2,
  },
  largePoleArm: {
    width: 10,
    height: 6,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: '#94A3B8',
    borderTopRightRadius: 4,
    position: 'absolute',
    left: 8,
    top: 6,
  },
  largeLampHead: {
    width: 10,
    height: 4,
    backgroundColor: '#64748B',
    position: 'absolute',
    left: 15,
    top: 12,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  largeGlowingBulb: {
    width: 4,
    height: 4,
    borderRadius: 2,
    position: 'absolute',
    left: 18,
    top: 15,
  },
  largeGatewayGraphic: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  largeGatewayBody: {
    width: 24,
    height: 14,
    backgroundColor: '#64748B',
    borderRadius: 3.5,
    position: 'absolute',
    bottom: 4,
  },
  largeGatewayAntenna: {
    width: 3,
    height: 12,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    top: 2,
    left: 14.5,
  },
  largeLedRow: {
    flexDirection: 'row',
    gap: 3,
    position: 'absolute',
    bottom: 7,
  },
  largeLedDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
  },
});

export default InstallerDashboardScreen;
