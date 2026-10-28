import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LanguageContext';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import AddressService from '../../services/AddressService';
import NagarpalikasCard from '../../components/NagarpalikasCard';
import SearchBar from '../../components/SearchBar';

const NagarpalikasScreen = ({ route, navigation }) => {
  const { districtId } = route.params;
  const { colors } = useTheme();
  const { t } = useTranslation();
  
  const [district, setDistrict] = useState(null);
  const [nagarpalikas, setNagarpalikas] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  useEffect(() => {
    setDistrict(AddressService.getDistrictById(districtId));
    setNagarpalikas(AddressService.getNagarpalikasByDistrict(districtId));
  }, [districtId]);

  const filteredNagarpalikas = React.useMemo(() => {
    return nagarpalikas.filter(n => n.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [nagarpalikas, searchQuery]);

  const renderHeader = () => {
    const title = district ? `${district.name} ${t('district', { defaultValue: 'District' })}` : t('allDistricts', { defaultValue: 'All Districts' });
    
    return (
      <View style={styles.headerContainer}>
        <View style={styles.topHeaderRow}>
          <Pressable style={styles.iconButton} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={[styles.pageTitle, { color: colors.text }]}>{t('nagarpalikas', { defaultValue: 'Nagarpalikas' })}</Text>
        </View>
        
        <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>
          {title} • {nagarpalikas.length} {t('nagarpalikas', { defaultValue: 'Nagarpalikas' })}
        </Text>
        
        <SearchBar 
          value={searchQuery} 
          onChangeText={setSearchQuery} 
          placeholder={t('searchNagarpalika', { defaultValue: 'Search nagarpalika...' })}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.primary }]}>
      {renderHeader()}
      <View style={{ flex: 1 }}>
        <FlatList
          data={filteredNagarpalikas}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <NagarpalikasCard 
              nagarpalika={item} 
              onPress={() => navigation.navigate('WardsScreen', { nagarpalikaId: item.id })} 
            />
          )}
        />
      </View>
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
});

export default NagarpalikasScreen;
