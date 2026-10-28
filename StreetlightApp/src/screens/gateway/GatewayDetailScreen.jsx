import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { reverseGeocodeCoordinates } from '../../services/LocationService';
import { useTheme } from '../../context/ThemeContext';
import CustomButton from '../../components/CustomButton';
export const GatewayDetailScreen = () => {
  const route = useRoute();
  const { id } = route.params || {};
  const { streetlights, toggleStreetlight } = useApp();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { colors } = useTheme();

  const styles = getStyles(colors);

  // Find the requested gateway (stored in the main asset list)
  const gateway = streetlights.find(s => s.id === id);

  const [resolvedAddress, setResolvedAddress] = React.useState('N/A');

  React.useEffect(() => {
    let active = true;
    const resolveLocation = async () => {
      if (!gateway) return;
      const loc = gateway.location || gateway.gpsLocation;
      if (!loc) {
        if (active) setResolvedAddress('N/A');
        return;
      }

      const isCoordinates =
        loc.toLowerCase().includes('lat') ||
        loc.toLowerCase().includes('lng') ||
        (gateway.latitude && gateway.longitude);

      if (isCoordinates) {
        const lat = gateway.latitude || 23.2599;
        const lng = gateway.longitude || 77.4126;

        // Fallback Bhopal address based on the EUI/ID to keep it stable
        const idNum = parseInt(gateway.id.replace(/\D/g, ''), 10) || 1;
        const fallbackAddress = [
          'Arera Colony, Bhopal, Madhya Pradesh, 462016',
          'Maharana Pratap Nagar, Bhopal, Madhya Pradesh, 462011',
          'Kolar Road, Bhopal, Madhya Pradesh, 462042',
          'TT Nagar, Bhopal, Madhya Pradesh, 462003',
          'Ayodhya Bypass, Bhopal, Madhya Pradesh, 462041'
        ][idNum % 5];

        const formatted = await reverseGeocodeCoordinates(lat, lng, fallbackAddress);
        if (active) {
          setResolvedAddress(formatted);
        }
      } else {
        if (active) setResolvedAddress(loc);
      }
    };

    resolveLocation();
    return () => {
      active = false;
    };
  }, [gateway]);

  if (!gateway) {
    return (
      <SafeAreaView style={styles.errorContainer}>
        <Ionicons name="warning" size={48} color={colors.danger} />
        <Text style={styles.errorText}>{t('assetNotFound')}</Text>
        <Pressable onPress={() => navigation.goBack()} style={styles.backLink}>
          <Text style={styles.backLinkText}>{t('returnToDashboard')}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const isOnline =
    gateway.connectionStatus === 'on' ||
    gateway.connectionStatus === 'ON' ||
    gateway.connectionStatus === true ||
    gateway.connectionStatus === 1 ||
    (gateway.status === 'ON' && !['off', 'OFF', 0, false].includes(gateway.connectionStatus));

  return (
    <SafeAreaView style={styles.container}>
      {/* Header section with Name and Serial Number */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
            {t(gateway.name)}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            EUI: {gateway.eui || 'N/A'}
          </Text>
        </View>
        <Pressable 
          onPress={() => navigation.navigate('StreetlightScreen', { filterGatewayName: gateway.name })}
          style={({ pressed }) => [
            styles.headerRightBtn, 
            pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] }
          ]}
        >
          <Text style={styles.headerRightText}>{t('viewLights')}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Circular ON/OFF button */}
        <View style={styles.toggleCenterContainer}>
          <Pressable
            onPress={() => toggleStreetlight(gateway.id)}
            style={({ pressed }) => [
              styles.circularButton,
              isOnline ? styles.circularButtonOn : styles.circularButtonOff,
              pressed && styles.circularButtonPressed,
            ]}
          >
            <View style={[styles.innerCircle]}>
              <Ionicons
                name="power"
                size={56}
                color={isOnline ? '#FFFFFF' : colors.textDark}
              />
              <Text style={[styles.switchLabel, isOnline ? styles.switchLabelOn : styles.switchLabelOff]}>
                {isOnline ? t('tapToTurnOff') : t('tapToTurnOn')}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Status display */}
        <View style={styles.statusBadgeContainer}>
          <View style={[styles.statusBadge, isOnline ? styles.statusBadgeOn : styles.statusBadgeOff]}>
            <View style={[styles.statusDot, { backgroundColor: isOnline ? colors.success : colors.danger }]} />
            <Text style={[styles.statusText, { color: isOnline ? colors.success : colors.danger }]}>
              {t('statusLabel')}: {isOnline ? (t('online', { defaultValue: 'Online' })) : (t('offline', { defaultValue: 'Offline' }))}
            </Text>
          </View>
        </View>

        {/* Asset Detailed Metadata Display */}
        <Text style={styles.sectionTitle}>{t('gatewayDetails')}</Text>

        <View style={styles.metadataCard}>
          {/* 1. Gateway Name */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="business-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('gatewayNameLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{t(gateway.name)}</Text>
          </View>

          {/* 2. EUI */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="barcode-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('euiLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{gateway.eui || 'N/A'}</Text>
          </View>

          {/* 3. Tenant ID */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="key-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('tenantIdLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{gateway.tenantId || '1'}</Text>
          </View>

          {/* 4. Pole Number */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="flag-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('poleNumberLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{gateway.poleNumber || 'N/A'}</Text>
          </View>
          
          {/* 5. Location */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="location-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('location')}</Text>
            </View>
            <Text style={styles.metaValue}>{resolvedAddress}</Text>
          </View>

          {/* 6. Installer Name */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="person-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('installerNameLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{t(gateway.installer) || 'N/A'}</Text>
          </View>

          {/* 7. Installation Date */}
          <View style={styles.metaRow}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="calendar-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('installedAtLabel')}</Text>
            </View>
            <Text style={styles.metaValue}>{gateway.installedAt || 'N/A'}</Text>
          </View>

          {/* 8. Last Maintenance */}
          <View style={[styles.metaRow, { borderBottomWidth: 0 }]}>
            <View style={styles.metaLabelCol}>
              <Ionicons name="construct-outline" size={18} color={colors.accentDark} style={styles.metaIcon} />
              <Text style={styles.metaLabel}>{t('Last Maintenance')}</Text>
            </View>
            <Text style={styles.metaValue}>{gateway.lastMaintenance || 'N/A'}</Text>
          </View>
        </View>



      </ScrollView>
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    backgroundColor: colors.primary,
    borderBottomWidth: 0,
  },
  backButton: {
    padding: Spacing.xs,
    justifyContent: 'center',
    alignItems: 'center',
    width: 40,
    height: 40,
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
    marginTop: 1,
    textAlign: 'center',
  },
  scrollContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xl * 2,
  },
  toggleCenterContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.xl,
  },
  circularButton: {
    width: 180,
    height: 180,
    borderRadius: 90,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    elevation: 8,
  },
  circularButtonOn: {
    backgroundColor: colors.accentDark,
    borderColor: colors.border,
    shadowColor: colors.accentDark,
    shadowRadius: 20,
  },
  circularButtonOff: {
    backgroundColor: colors.surfaceDark,
    borderColor: colors.border,
    shadowColor: '#000000',
    shadowRadius: 10,
  },
  circularButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  innerCircle: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchLabel: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: Spacing.sm,
    letterSpacing: 1.2,
  },
  switchLabelOn: {
    color: '#FFFFFF',
  },
  switchLabelOff: {
    color: colors.textDark,
  },
  statusBadgeContainer: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderRadius: Roundness.round,
    borderWidth: 1.2,
  },
  statusBadgeOn: {
    backgroundColor: colors.successBg,
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  statusBadgeOff: {
    backgroundColor: colors.dangerBg,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  sectionTitle: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: Spacing.md,
  },
  metadataCard: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.lg,
    borderWidth: 1.2,
    borderColor: colors.border,
    paddingHorizontal: Spacing.md,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1.2,
    borderBottomColor: colors.border,
  },
  metaLabelCol: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaIcon: {
    marginRight: Spacing.sm,
  },
  metaLabel: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '600',
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    flex: 1,
    textAlign: 'right',
    marginLeft: Spacing.md,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  errorText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  backLink: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: colors.surface,
    borderRadius: Roundness.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backLinkText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accentDark,
  },
  headerRightBtn: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderRadius: Roundness.sm,
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  headerRightText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
  },
});

export default GatewayDetailScreen;
