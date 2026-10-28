import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { Spacing } from '../../constants/spacing';
import { Roundness } from '../../constants/layout';

// Custom character mapping to match native alphabet scripts perfectly
const languageIcons = {
  en: 'A',
  hi: 'अ',
  pa: 'ੳ',
  mr: 'म',
  te: 'త',
  ta: 'த',
  kn: 'ಕ',
  bn: 'ব',
  gu: 'ગ',
  ml: 'മ',
  ur: 'ا',
  or: 'ଅ',
  as: 'অ',
  kok: 'क',
  mai: 'म',
  sa: 'सं',
  ks: 'क',
  mni: 'ꯃ',
  brx: 'ब',
  doi: 'ड',
};

export const LanguageScreen = () => {
  const { locale, changeLanguage, languages, t } = useTranslation();
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();

  const handleSelect = (code) => {
    changeLanguage(code);
    navigation.goBack();
  };

  const styles = getStyles(colors, isDark);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.primary} />
      
      {/* Header Bar */}
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Feather name="arrow-left" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('selectLanguage') || 'Select Language'}</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Language List */}
      <FlatList
        data={languages}
        keyExtractor={(item) => item.code}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        renderItem={({ item, index }) => {
          const isSelected = item.code === locale;
          
          // Determine custom borders for top and bottom elements in the list to round the card container edges
          const isFirst = index === 0;
          const isLast = index === languages.length - 1;
          
          const itemStyle = [
            styles.languageItem,
            isSelected && styles.languageItemActive,
            isFirst && styles.languageItemFirst,
            isLast && styles.languageItemLast,
          ];

          // Fetch native character representation
          const displayChar = languageIcons[item.code] || (item.nativeName ? item.nativeName.charAt(0) : 'L');

          return (
            <Pressable
              style={itemStyle}
              onPress={() => handleSelect(item.code)}
            >
              <View style={styles.languageInfo}>
                {/* Native Character Circular Badge */}
                <View style={[styles.badgeCircle, isSelected && styles.badgeCircleActive]}>
                  <Text style={[styles.badgeText, isSelected && styles.badgeTextActive]}>
                    {displayChar}
                  </Text>
                </View>
                
                {/* Language Labels */}
                <View style={styles.textContainer}>
                  <Text
                    style={[
                      styles.languageName,
                      isSelected && styles.languageTextActive,
                    ]}
                  >
                    {item.nativeName}
                  </Text>
                  <Text
                    style={[
                      styles.languageNative,
                      isSelected && styles.languageSubtextActive,
                    ]}
                  >
                    {item.name}
                  </Text>
                </View>
              </View>

              {/* Selection Indicator on the Right */}
              {isSelected && (
                <Feather name="check" size={22} color={colors.accent} style={styles.checkIcon} />
              )}
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
};

const getStyles = (colors, isDark) => {
  const activeBgColor = colors.accentLight;
  const activeTextColor = colors.accentDark;
  const activeSubtextColor = colors.accent;
  const activeBadgeBgColor = colors.border;
  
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
    },
    backButton: {
      padding: Spacing.xs,
      justifyContent: 'center',
      alignItems: 'center',
      width: 40,
      height: 40,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
      textAlign: 'center',
      flex: 1,
    },
    listContent: {
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
      paddingBottom: Spacing.xl * 2,
    },
    languageItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
      backgroundColor: colors.surface,
    },
    languageItemFirst: {
      borderTopLeftRadius: Roundness.md,
      borderTopRightRadius: Roundness.md,
    },
    languageItemLast: {
      borderBottomLeftRadius: Roundness.md,
      borderBottomRightRadius: Roundness.md,
    },
    languageItemActive: {
      backgroundColor: activeBgColor,
    },
    languageInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    badgeCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.surfaceDark,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: Spacing.md,
    },
    badgeCircleActive: {
      backgroundColor: activeBadgeBgColor,
    },
    badgeText: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    badgeTextActive: {
      color: activeTextColor,
    },
    textContainer: {
      flexDirection: 'column',
    },
    languageName: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    languageNative: {
      fontSize: 13,
      color: colors.textMuted,
    },
    languageTextActive: {
      color: activeTextColor,
    },
    languageSubtextActive: {
      color: activeSubtextColor,
    },
    checkIcon: {
      fontWeight: 'bold',
    },
  });
};

export default LanguageScreen;
