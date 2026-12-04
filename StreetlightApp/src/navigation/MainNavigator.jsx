import { Ionicons } from '@expo/vector-icons';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MenuScreen from '../screens/menu/MenuScreen';
import NotificationScreen from '../screens/notification/NotificationScreen';
import ScannerScreen from '../screens/scanner/ScannerScreen';
import ChangeSettingScreen from '../screens/setting/PersonalinfoScreen';
import SettingScreen from '../screens/setting/SettingScreen';
import LanguageScreen from '../screens/setting/LanguageScreen';
import AddStreetlightScreen from '../screens/streetlight/AddStreetlightScreen';
import StreetlightDetailScreen from '../screens/streetlight/StreetlightDetailScreen';
import StreetlightScreen from '../screens/streetlight/StreetlightScreen';
import ScheduleScreen from '../screens/menu/ScheduleScreen';
import AddGatewayScreen from '../screens/gateway/AddGatewayScreen';
import GatewayDetailScreen from '../screens/gateway/GatewayDetailScreen';
import GatewayScreen from '../screens/gateway/GatewayScreen';
import TeamScreen from '../screens/team/TeamScreen';
import TeamDetailScreen from '../screens/team/AllottedZoneScreen';
import MapScreen from '../screens/map/MapScreen';

import AddressScreen from '../screens/admin/AddressScreen';
import NagarpalikasScreen from '../screens/admin/NagarpalikasScreen';
import WardsScreen from '../screens/admin/WardsScreen';

import DashboardStack from './DashboardStack';
import SettingStack from './SettingStack';

import { Spacing } from '../constants/spacing';
import { Typography } from '../constants/typography';

import { useTranslation } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

const Stack = createNativeStackNavigator();

// Custom Tabs shell that switches between screens
const MainTabs = () => {
  const [activeTab, setActiveTab] = useState('Dashboard');
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const navigation = useNavigation();

  const styles = getStyles(colors);

  const tabs = [
    { name: 'Dashboard', label: t('dashboard'), activeIcon: 'grid', inactiveIcon: 'grid-outline' },
    { name: 'Menu', label: t('menu', { defaultValue: 'Menu' }), activeIcon: 'menu', inactiveIcon: 'menu-outline' },
    { name: 'Map', label: t('map', { defaultValue: 'Map' }), activeIcon: 'map', inactiveIcon: 'map-outline' },
    { name: 'Profile', label: t('profile'), activeIcon: 'person', inactiveIcon: 'person-outline' },
  ];

  const selectTab = (tabName) => {
    if (tabName === 'Map') {
      navigation.navigate('MapScreen');
      return;
    }
    setActiveTab(tabName);
  };

  return (
    <View style={styles.container}>
      {/* Active screen content */}
      <View style={styles.screenContainer}>
        {activeTab === 'Dashboard' && <DashboardStack />}
        {activeTab === 'Menu' && <MenuScreen />}
        {activeTab === 'Profile' && <SettingStack />}
      </View>

      {/* Redesigned Flat Bottom Tab Bar */}
      <View
        style={[
          styles.tabBarContainer,
          {
            paddingBottom: insets.bottom > 0 ? insets.bottom : Spacing.xs,
          },
        ]}
      >
        <View style={styles.tabBar}>
          {tabs.map((tab) => {
            const isActive = activeTab === tab.name;
            const activeColor = colors.accentDark;
            const inactiveColor = colors.textDark; // matching placeholder/disabled style
            const color = isActive ? activeColor : inactiveColor;

            return (
              <Pressable
                key={tab.name}
                style={styles.tabButton}
                onPress={() => selectTab(tab.name)}
              >
                <View style={styles.iconWrapper}>
                  <Ionicons
                    name={isActive ? tab.activeIcon : tab.inactiveIcon}
                    size={24}
                    color={color}
                    style={{ marginBottom: 4 }}
                  />
                  <Text style={[styles.tabLabel, { color }]}>
                    {tab.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
};

export const MainNavigator = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MainTabs" component={MainTabs} />
      <Stack.Screen name="Scanner" component={ScannerScreen} />
      <Stack.Screen name="Notifications" component={NotificationScreen} />

      {/* Address / Geography screens */}
      <Stack.Screen name="AddressScreen" component={AddressScreen} />
      <Stack.Screen name="NagarpalikasScreen" component={NagarpalikasScreen} />
      <Stack.Screen name="WardsScreen" component={WardsScreen} />
      <Stack.Screen name="MapScreen" component={MapScreen} />

      {/* Streetlight screens */}
      <Stack.Screen name="AddStreetlight" component={AddStreetlightScreen} />
      <Stack.Screen name="StreetlightDetail" component={StreetlightDetailScreen} />
      <Stack.Screen name="StreetlightScreen" component={StreetlightScreen} />
      <Stack.Screen name="ScheduleScreen" component={ScheduleScreen} />

      {/* Gateway screens */}
      <Stack.Screen name="AddGateway" component={AddGatewayScreen} />
      <Stack.Screen name="GatewayDetail" component={GatewayDetailScreen} />
      <Stack.Screen name="GatewayScreen" component={GatewayScreen} />

      {/* Settings screens */}
      <Stack.Screen name="Settings" component={SettingScreen} />
      <Stack.Screen name="ChangeSetting" component={ChangeSettingScreen} />
      <Stack.Screen name="Language" component={LanguageScreen} />

      {/* Team screens */}
      <Stack.Screen name="TeamScreen" component={TeamScreen} />
      <Stack.Screen name="TeamDetail" component={TeamDetailScreen} />
      <Stack.Screen name="AllottedZoneScreen" component={TeamDetailScreen} />
    </Stack.Navigator>
  );
};

const getStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  screenContainer: {
    flex: 1,
  },
  tabBarContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.primary,
    borderTopWidth: 0,
    shadowColor: 'transparent',
    elevation: 0,
  },
  tabBar: {
    flexDirection: 'row',
    height: 64,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tabButton: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    ...Typography.caption,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
});

export default MainNavigator;
