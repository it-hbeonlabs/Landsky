import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  TextInput,
  StatusBar,
  Modal,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import StreetlightCard from '../../components/StreetlightCard';
import { Spacing } from '../../constants/spacing';
import { Typography } from '../../constants/typography';
import { Roundness } from '../../constants/layout';
import { useApp } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';

export const StreetlightScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { filterGatewayName } = route.params || {};
  const { streetlights, deleteStreetlight, user } = useApp();
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  
  // Filter states
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState(route.params?.statusFilter || 'ALL');

  const styles = getStyles(colors);

  // Filter streetlights list for streetlights only (not gateways)
  const lights = useMemo(() => {
    return streetlights.filter(s => !s.isGateway);
  }, [streetlights]);

  // Filter list based on search query and status filter
  const filteredStreetlights = useMemo(() => {
    return lights.filter(light => {
      const nameMatch = light.name && light.name.toLowerCase().includes(searchQuery.toLowerCase());
      const euiMatch = light.eui && light.eui.toLowerCase().includes(searchQuery.toLowerCase());
      const poleMatch = light.poleNumber && light.poleNumber.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesSearch = nameMatch || euiMatch || poleMatch;

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ON' && (light.connectionStatus === 'on' || light.connectionStatus === 'ON')) ||
        (statusFilter === 'OFF' && (light.connectionStatus === 'off' || light.connectionStatus === 'OFF' || !light.connectionStatus)) ||
        (statusFilter === 'FAULTY' && light.faultStatus && (() => {
          const fs = String(light.faultStatus).trim().toLowerCase();
          return fs !== 'normal' && fs !== 'active' && fs !== 'ok' && fs !== '0' && fs !== 'false' && fs !== 'null' && fs !== 'undefined' && fs !== '';
        })());

      const matchesGateway = filterGatewayName ? light.gatewayName === filterGatewayName : true;

      return matchesSearch && matchesStatus && matchesGateway;
    });
  }, [lights, searchQuery, statusFilter, filterGatewayName]);

  const handleCardPress = (id) => {
    navigation.navigate('StreetlightDetail', { id });
  };

  const getFilterLabel = () => {
    switch (statusFilter) {
      case 'ON': return t('activeFilter');
      case 'OFF': return t('offlineFilter');
      case 'FAULTY': return t('faulty');
      default: return t('allFilter');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.primary} />

      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('streetlights')}</Text>
        <Pressable
          onPress={() => setShowFilters(true)}
          style={({ pressed }) => [
            styles.filterButton,
            pressed && styles.pressed,
            statusFilter !== 'ALL' && styles.filterButtonActive
          ]}
        >
          <Ionicons
            name="options-outline"
            size={22}
            color={statusFilter !== 'ALL' ? colors.surface : colors.text}
          />
        </Pressable>
      </View>

      {/* Content */}
      <View style={styles.content}>
        {/* Search Bar */}
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t('searchLightPlaceholder')}
            placeholderTextColor={colors.textDark}
            style={styles.searchInput}
          />
          {searchQuery ? (
            <Pressable onPress={() => setSearchQuery('')} style={styles.clearSearchBtn}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* Current Active Filter Badge */}
        {statusFilter !== 'ALL' && (
          <View style={styles.badgeContainer}>
            <Text style={styles.badgeText}>
              {t('status')}: {getFilterLabel()}
            </Text>
            <Pressable onPress={() => setStatusFilter('ALL')} style={styles.badgeCloseBtn}>
              <Ionicons name="close-circle" size={14} color={colors.text} />
            </Pressable>
          </View>
        )}

        {/* Streetlight List */}
        <FlatList
          data={filteredStreetlights}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <StreetlightCard
              item={item}
              onPress={handleCardPress}
              onDelete={deleteStreetlight}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <View style={styles.poleGraphic}>
                  <View style={styles.mainPoleBar} />
                  <View style={styles.poleArm} />
                  <View style={styles.lampHead} />
                  <View style={[styles.glowingBulb, { backgroundColor: '#94A3B8' }]} />
                </View>
              </View>
              <Text style={styles.emptyTitle}>{t('noStreetlightsFound')}</Text>
              <Text style={styles.emptySub}>
                {searchQuery || statusFilter !== 'ALL'
                  ? t('adjustGatewayFilter')
                  : t('addStreetlightToStart')}
              </Text>
            </View>
          }
        />
      </View>

      {/* Dropdown Menu Modal */}
      <Modal
        visible={showFilters}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowFilters(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setShowFilters(false)}>
          <View style={styles.dropdownPositionContainer}>
            <View style={styles.dropdownMenu}>
              {[
                { value: 'ALL', label: t('allFilter', { defaultValue: 'All' }), icon: 'grid-outline' },
                { value: 'ON', label: t('online', { defaultValue: 'Online' }), icon: 'checkmark-circle-outline', color: colors.success },
                { value: 'OFF', label: t('offline', { defaultValue: 'Offline' }), icon: 'alert-circle-outline', color: colors.danger },
                { value: 'FAULTY', label: t('faulty', { defaultValue: 'Faulty' }), icon: 'warning-outline', color: '#F59E0B' },
              ].map(opt => (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    setStatusFilter(opt.value);
                    setShowFilters(false);
                  }}
                  style={[
                    styles.dropdownItem,
                    statusFilter === opt.value && styles.dropdownItemActive,
                  ]}
                >
                  <Ionicons 
                    name={opt.icon} 
                    size={16} 
                    color={statusFilter === opt.value ? colors.accentDark : (opt.color || colors.textMuted)} 
                    style={{ marginRight: 10 }}
                  />
                  <Text
                    style={[
                      styles.dropdownItemText,
                      statusFilter === opt.value && styles.dropdownItemTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                  {statusFilter === opt.value && (
                    <Ionicons name="checkmark" size={16} color={colors.accentDark} style={{ marginLeft: 'auto' }} />
                  )}
                </Pressable>
              ))}
            </View>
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
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    backgroundColor: colors.primary,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.accentDark,
  },
  pressed: {
    opacity: 0.7,
    backgroundColor: colors.surfaceDark,
  },
  headerTitle: {
    ...Typography.h3,
    color: colors.text,
    fontWeight: '800',
    flex: 1,
    textAlign: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 25,
    paddingHorizontal: Spacing.md,
    height: 46,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: Spacing.md,
  },
  searchIcon: {
    marginRight: Spacing.xs,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    height: '100%',
  },
  clearSearchBtn: {
    padding: 4,
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceDark,
    borderRadius: 16,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    marginRight: 6,
  },
  badgeCloseBtn: {
    padding: 2,
  },
  listContent: {
    paddingBottom: Spacing.xl,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl * 2,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.surface,
    borderWidth: 1.2,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  // Custom streetlight graphic styling for empty state
  poleGraphic: {
    width: 36,
    height: 44,
    position: 'relative',
  },
  mainPoleBar: {
    width: 2,
    height: 34,
    backgroundColor: '#94A3B8',
    position: 'absolute',
    left: 8,
    bottom: 3,
  },
  poleArm: {
    width: 12,
    height: 7,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderColor: '#94A3B8',
    borderTopRightRadius: 4,
    position: 'absolute',
    left: 8,
    top: 7,
  },
  lampHead: {
    width: 9,
    height: 3.5,
    backgroundColor: '#64748B',
    position: 'absolute',
    left: 15,
    top: 13,
    borderBottomLeftRadius: 1.5,
    borderBottomRightRadius: 1.5,
  },
  glowingBulb: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    position: 'absolute',
    left: 18,
    top: 16,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginTop: Spacing.sm,
  },
  emptySub: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.lg,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  dropdownPositionContainer: {
    position: 'absolute',
    top: 60,
    right: Spacing.lg,
    width: 170,
  },
  dropdownMenu: {
    backgroundColor: colors.surface,
    borderRadius: Roundness.md,
    borderWidth: 1.2,
    borderColor: colors.border,
    paddingVertical: 6,
    shadowColor: colors.cardShadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
  },
  dropdownItemActive: {
    backgroundColor: colors.surfaceDark,
  },
  dropdownItemText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  dropdownItemTextActive: {
    color: colors.text,
    fontWeight: '700',
  },
});

export default StreetlightScreen;
