import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useTranslation } from '../../context/LanguageContext';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';
import AddressService from '../../services/AddressService';
import WardsCard from '../../components/WardsCard';
import SearchBar from '../../components/SearchBar';

const WardsScreen = ({ route, navigation }) => {
  const { nagarpalikaId } = route.params;
  const { colors } = useTheme();
  const { t } = useTranslation();
  
  const [nagarpalika, setNagarpalika] = useState(null);
  const [wards, setWards] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  useEffect(() => {
    setNagarpalika(AddressService.getNagarpalikaById(nagarpalikaId));
    setWards(AddressService.getWardsByNagarpalika(nagarpalikaId));
  }, [nagarpalikaId]);

  const filteredWards = React.useMemo(() => {
    return wards.filter(w => w.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [wards, searchQuery]);

  const renderHeader = () => {
    const title = nagarpalika ? `${nagarpalika.name} ${t('nagarpalika', { defaultValue: 'Nagarpalika' })}` : t('allNagarpalikas', { defaultValue: 'All Nagarpalikas' });
    
    return (
      <View style={styles.headerContainer}>
        <View style={styles.topHeaderRow}>
          <Pressable style={styles.iconButton} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={[styles.pageTitle, { color: colors.text }]}>{t('wards', { defaultValue: 'Wards' })}</Text>
        </View>
        
        <Text style={[styles.pageSubtitle, { color: colors.textMuted }]}>
          {title} • {wards.length} {t('wards', { defaultValue: 'Wards' })}
        </Text>
        
        <SearchBar 
          value={searchQuery} 
          onChangeText={setSearchQuery} 
          placeholder={t('searchWard', { defaultValue: 'Search ward...' })}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.primary }]}>
      {renderHeader()}
      <View style={{ flex: 1 }}>
        <FlatList
          data={filteredWards}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <WardsCard 
              ward={item} 
              // the user wants WardsCard to navigate to MapScreen
              onPress={() => navigation.navigate('MapScreen', { wardId: item.id })} 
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

export default WardsScreen;
