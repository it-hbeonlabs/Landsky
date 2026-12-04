import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';

export const MenuScreen = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const { user } = useApp();

  const roleLower = String(user?.role || '').toLowerCase().trim();
  const isInstaller = roleLower === 'installer';

  const styles = getStyles(colors);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.primary} />

      {/* Clean Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t('menu', { defaultValue: 'Menu' })}</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.subtitle}>
          {t('selectMenuOption', { defaultValue: 'Select a category to manage' })}
        </Text>

        {/* Gateways Card */}
        <Pressable
          style={({ pressed }) => [
            styles.card,
            pressed && styles.cardPressed,
          ]}
          onPress={() => navigation.navigate('GatewayScreen')}
        >
          <View style={[styles.iconContainer, styles.iconContainerGateway]}>
            <View style={styles.gatewayGraphic}>
              <View style={styles.gatewayBody} />
              <View style={styles.gatewayAntenna} />
              <View style={styles.ledRow}>
                <View style={[styles.ledDot, { backgroundColor: colors.success }]} />
                <View style={[styles.ledDot, { backgroundColor: '#94A3B8' }]} />
                <View style={[styles.ledDot, { backgroundColor: '#94A3B8' }]} />
              </View>
            </View>
          </View>
          <View style={styles.cardDetails}>
            <Text style={styles.cardTitle}>{t('gateways')}</Text>
            <Text style={styles.cardSub}>{t('manageGateways')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} style={styles.arrowIcon} />
        </Pressable>

        {/* Streetlights Card */}
        <Pressable
          style={({ pressed }) => [
            styles.card,
            pressed && styles.cardPressed,
          ]}
          onPress={() => navigation.navigate('StreetlightScreen')}
        >
          <View style={styles.iconContainer}>
            <View style={styles.poleGraphic}>
              <View style={styles.mainPoleBar} />
              <View style={styles.poleArm} />
              <View style={styles.lampHead} />
              <View style={[styles.glowingBulb, { backgroundColor: '#FFD54F' }]} />
            </View>
          </View>
          <View style={styles.cardDetails}>
            <Text style={styles.cardTitle}>{t('streetlights')}</Text>
            <Text style={styles.cardSub}>{t('manageStreetlights')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} style={styles.arrowIcon} />
        </Pressable>

        {/* Set Schedule Card */}
        <Pressable
          style={({ pressed }) => [
            styles.card,
            pressed && styles.cardPressed,
          ]}
          onPress={() => navigation.navigate('ScheduleScreen')}
        >
          <View style={styles.iconContainer}>
            <Ionicons name="calendar-outline" size={26} color="#64748B" />
          </View>
          <View style={styles.cardDetails}>
            <Text style={styles.cardTitle}>{t('setSchedule', { defaultValue: 'Global Schedule' })}</Text>
            <Text style={styles.cardSub}>{t('manageSchedules', { defaultValue: 'Manage lighting schedules' })}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} style={styles.arrowIcon} />
        </Pressable>

        {isInstaller ? (
          /* Allotted Zone Card */
          <Pressable
            style={({ pressed }) => [
              styles.card,
              pressed && styles.cardPressed,
            ]}
            onPress={() => navigation.navigate('AllottedZoneScreen')}
          >
            <View style={styles.iconContainer}>
              <Ionicons name="location-outline" size={26} color="#64748B" />
            </View>
            <View style={styles.cardDetails}>
              <Text style={styles.cardTitle}>{t('allottedZone', { defaultValue: 'Allotted Zone' })}</Text>
              <Text style={styles.cardSub}>{t('viewAllottedZones', { defaultValue: 'View zones allotted to you.' })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} style={styles.arrowIcon} />
          </Pressable>
        ) : (
          /* Team Card */
          <Pressable
            style={({ pressed }) => [
              styles.card,
              pressed && styles.cardPressed,
            ]}
            onPress={() => navigation.navigate('TeamScreen')}
          >
            <View style={styles.iconContainer}>
              <Ionicons name="people-outline" size={26} color="#64748B" />
            </View>
            <View style={styles.cardDetails}>
              <Text style={styles.cardTitle}>{t('team', { defaultValue: 'Team' })}</Text>
              <Text style={styles.cardSub}>{t('manageTeam', { defaultValue: 'Manage users, installers, and pending approvals.' })}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} style={styles.arrowIcon} />
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderBottomWidth: 0,
  },
  headerTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  subtitle: {
    ...Typography.body,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: Spacing.xl,
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1.2,
    borderColor: colors.border,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardPressed: {
    backgroundColor: colors.surfaceDark,
    borderColor: colors.accent,
    transform: [{ scale: 0.99 }],
  },
  iconContainer: {
    width: 54,
    height: 54,
    borderRadius: Roundness.md,
    backgroundColor: colors.surfaceDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconContainerGateway: {
    backgroundColor: colors.successBg,
  },
  cardDetails: {
    flex: 1,
    justifyContent: 'center',
  },
  cardTitle: {
    ...Typography.bodyBold,
    color: colors.text,
    fontSize: 16,
    marginBottom: 4,
  },
  cardSub: {
    ...Typography.caption,
    color: colors.textMuted,
    lineHeight: 16,
  },
  arrowIcon: {
    marginLeft: Spacing.sm,
  },
  // Original Graphic styles scaled down
  poleGraphic: {
    width: 30,
    height: 38,
    position: 'relative',
  },
  mainPoleBar: {
    width: 2,
    height: 28,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    left: 6,
    bottom: 3,
  },
  poleArm: {
    width: 10,
    height: 6,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: '#94A3B8',
    borderTopRightRadius: 4,
    position: 'absolute',
    left: 6,
    top: 6,
  },
  lampHead: {
    width: 8,
    height: 3,
    backgroundColor: '#64748B',
    position: 'absolute',
    left: 12,
    top: 11,
    borderBottomLeftRadius: 1.5,
    borderBottomRightRadius: 1.5,
  },
  glowingBulb: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    position: 'absolute',
    left: 15,
    top: 14,
  },
  gatewayGraphic: {
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  gatewayBody: {
    width: 22,
    height: 12,
    backgroundColor: '#64748B',
    borderRadius: 3,
    position: 'absolute',
    bottom: 3,
  },
  gatewayAntenna: {
    width: 2.5,
    height: 10,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    top: 2,
    left: 13,
  },
  ledRow: {
    flexDirection: 'row',
    gap: 2,
    position: 'absolute',
    bottom: 6,
  },
  ledDot: {
    width: 2,
    height: 2,
    borderRadius: 1,
  },
});

export default MenuScreen;
