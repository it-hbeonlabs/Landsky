import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LanguageContext';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import { AddressService } from '../../services/AddressService';
import DistrictsCard from '../../components/DistrictsCard';
import SearchBar from '../../components/SearchBar';
import AddLocationModal from '../../components/AddLocationModal';

const AddressScreen = ({ navigation }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [districts, setDistricts] = useState(() => AddressService.getDistricts());
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const loadDistricts = useCallback(() => {
    let active = true;
    AddressService.fetchDistricts().then((list) => {
      if (active) {
        setDistricts([...list]);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(loadDistricts);

  const filteredDistricts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return districts;
    return districts.filter(d => d.name.toLowerCase().includes(q));
  }, [districts, searchQuery]);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.topHeaderRow}>
        <Pressable style={styles.iconButton} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.pageTitle, { color: colors.text }]}>{t('districts', { defaultValue: 'Districts' })}</Text>
      </View>

      <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>
        {t('districts', { defaultValue: 'Districts' })}: {districts.length}
      </Text>

      <View style={styles.searchRow}>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={t('searchDistrict', { defaultValue: 'Search district...' })}
          containerStyle={styles.searchBarInRow}
        />
        <Pressable
          onPress={() => setShowAddModal(true)}
          accessibilityLabel={t('addLocation', { defaultValue: 'Add Location' })}
          style={({ pressed }) => [
            styles.addButton,
            { backgroundColor: colors.accent },
            pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
          ]}
        >
          <Ionicons name="add" size={24} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.primary }]}>
      {renderHeader()}
      <View style={{ flex: 1 }}>
        <FlatList
          data={filteredDistricts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <DistrictsCard
              district={item}
              onPress={() => navigation.navigate('NagarpalikasScreen', { districtId: item.id })}
            />
          )}
          ListEmptyComponent={
            <View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                {t('noDistrictsMatch', { defaultValue: 'No districts match your search.' })}
              </Text>
            </View>
          }
        />
      </View>

      <AddLocationModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onLocationAdded={(updatedDistricts) => setDistricts([...updatedDistricts])}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xxl * 2,
  },
  headerContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
    position: 'relative',
  },
  iconButton: {
    padding: 4,
    position: 'absolute',
    left: 0,
    zIndex: 1,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  pageSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: Spacing.lg,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  searchBarInRow: {
    flex: 1,
    marginBottom: 0,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: Roundness.round,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyBox: {
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderRadius: Roundness.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '500',
  },
});

export default AddressScreen;
