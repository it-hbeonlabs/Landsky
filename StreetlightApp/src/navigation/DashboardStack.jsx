import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AdminDashboardScreen from '../screens/admin/AdminDashboardScreen';
import InstallerDashboardScreen from '../screens/installer/InstallerDashboardScreen';
import { useApp } from '../context/AppContext';

const Stack = createNativeStackNavigator();

export const DashboardStack = () => {
  const { user } = useApp();
  const isAdmin = user?.role === 'User' || user?.role === 'SuperAdmin';

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen 
        name="Dashboard" 
        component={isAdmin ? AdminDashboardScreen : InstallerDashboardScreen} 
      />
    </Stack.Navigator>
  );
};

export default DashboardStack;
