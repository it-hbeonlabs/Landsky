import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import AddressService from '../../services/AddressService';
import AllottedZoneCard from '../../components/AllottedZoneCard';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';

export const TeamDetailScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const { user, fetchMemberZones, removeZoneAllotment } = useApp();

  const member = route.params?.member || null;
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const roleLower = String(user?.role || '').toLowerCase().trim();
  const isSuperAdmin = roleLower === 'superadmin';
  const isUser = roleLower === 'user';
  const isInstaller = roleLower === 'installer';
  const targetUserId = isInstaller ? user?.id : member?.id;
  const memberRoleLower = String(member?.role || '').toLowerCase().trim();
  const canDeleteZones =
    isSuperAdmin || (isUser && memberRoleLower === 'installer');

  const loadZones = useCallback(async (isRefresh = false) => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }
    if (!isRefresh) setLoading(true);
    setError('');
    try {
      const res = await fetchMemberZones(targetUserId);
      if (res.success) {
        setZones(res.zones || []);
      } else {
        setError(res.error || 'Failed to load allotted zones');
      }
    } catch {
      setError('Failed to load allotted zones');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [targetUserId, fetchMemberZones]);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadZones(true);
  };

  const handleDirectionPress = (zone) => {
    const coords = AddressService.getZoneCoordinates({
      district: zone.district || zone.location,
      nagarpalika: zone.nagarpalika || zone.area,
      ward: zone.ward || zone.region,
    });
    navigation.navigate('MapScreen', {
      focusLocation: {
        ...coords,
        label: zone.zone_name,
      },
    });
  };

  const handleRemoveZone = (zone) => {
    Alert.alert(
      t('removeZone', { defaultValue: 'Remove Zone Allotment' }),
      `Remove "${zone.zone_name}"?`,
      [
        { text: t('cancel', { defaultValue: 'Cancel' }), style: 'cancel' },
        {
          text: t('remove', { defaultValue: 'Remove' }),
          style: 'destructive',
          onPress: async () => {
            const res = await removeZoneAllotment(zone.id);
            if (res.success) {
              setZones((prev) => prev.filter((z) => z.id !== zone.id));
            } else {
              Alert.alert(t('error', { defaultValue: 'Error' }), res.error || 'Failed to remove zone');
            }
          },
        },
      ]
    );
  };

  const styles = getStyles(colors);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.primary} />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {t('allottedZones', { defaultValue: 'Allotted Zones' })}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="small" color="#10B981" />
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Text style={[styles.emptyStateText, { color: colors.error }]}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={zones}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <AllottedZoneCard
              item={item}
              canDelete={canDeleteZones}
              onDirectionPress={handleDirectionPress}
              onDeletePress={handleRemoveZone}
            />
          )}
          contentContainerStyle={zones.length === 0 ? styles.emptyListContainer : styles.listContainer}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.accent} />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Ionicons name="map-outline" size={40} color={colors.textMuted} style={{ opacity: 0.5, marginBottom: Spacing.sm }} />
              <Text style={styles.emptyStateText}>No allotted zones.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    height: 56,
    backgroundColor: colors.primary,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Roundness.full,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  headerTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
  },
  listContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  emptyListContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
  },
  emptyStateText: {
    ...Typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
});

export default TeamDetailScreen;
