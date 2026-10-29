import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useTranslation } from '../../context/LanguageContext';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import AddressService from '../../services/AddressService';
import DistrictsCard from '../../components/DistrictsCard';
import SearchBar from '../../components/SearchBar';


const AddressScreen = ({ navigation }) => {
  const { colors } = useTheme();
  const { streetlights } = useApp();
  const { t } = useTranslation();
  
  const [districts, setDistricts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  const totalGateways = React.useMemo(() => {
    return streetlights ? new Set(streetlights.filter(l => l.gateway_id).map(l => l.gateway_id)).size : 24;
  }, [streetlights]);
  
  const totalLights = React.useMemo(() => {
    return streetlights ? streetlights.length : 520;
  }, [streetlights]);
  
  useEffect(() => {
    // In the future, we would map real gateways/lights to these districts if they had location tags.
    // For now, AddressService provides the static mapped hierarchy just like the web app.
    setDistricts(AddressService.getDistricts());
  }, [streetlights]);

  const filteredDistricts = React.useMemo(() => {
    return districts.filter(d => d.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [districts, searchQuery]);

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.topHeaderRow}>
        <Pressable style={styles.iconButton} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.pageTitle, { color: colors.text }]}>{t('districts', { defaultValue: 'Districts' })}</Text>
      </View>
      
      {/* <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>
        Browse active smart street lighting districts across the region, inspect nagarpalika and ward directories, and drill into live light health.
      </Text> */}

      <View style={styles.kpiContainer}>
        <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>{t('districts', { defaultValue: 'Districts' })}</Text>
          <Text style={[styles.kpiValue, { color: colors.text }]}>{districts.length}</Text>
        </View>
        <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>{t('gateways', { defaultValue: 'Gateways' })}</Text>
          <Text style={[styles.kpiValue, { color: colors.text }]}>{totalGateways}</Text>
        </View>
        <View style={[styles.kpiBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>{t('streetLights', { defaultValue: 'Street Lights' })}</Text>
          <Text style={[styles.kpiValue, { color: colors.text }]}>{totalLights}</Text>
        </View>
      </View>
      
      <SearchBar 
        value={searchQuery} 
        onChangeText={setSearchQuery} 
        placeholder={t('searchDistrict', { defaultValue: 'Search district...' })}
      />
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
        />
      </View>
    </SafeAreaView>
  );
};

import { Pressable } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xxl * 2, // Space for bottom tab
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
  // pageSubtitle: {
  //   fontSize: 14,
  //   lineHeight: 20,
  //   marginBottom: Spacing.lg,
  // },
  kpiContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  kpiBox: {
    flex: 1,
    borderWidth: 1.2,
    borderRadius: Roundness.md,
    padding: Spacing.md,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
  },
});

export default AddressScreen;
