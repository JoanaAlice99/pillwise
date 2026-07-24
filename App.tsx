import React, { useState, useEffect } from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from './src/utils/theme';
import { AlertProvider } from './src/utils/alertContext';
import { hasPin, getAttempts, clearAllData } from './src/utils/pin';
import PinScreen from './src/screens/PinScreen';
import HomeScreen from './src/screens/HomeScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import AddMedicationScreen from './src/screens/AddMedicationScreen';
import EditMedicationScreen from './src/screens/EditMedicationScreen';
import MedicationDetailScreen from './src/screens/MedicationDetailScreen';

const MAX_ATTEMPTS = 5;

type RootStackParamList = {
  MainTabs: undefined;
  AddMedication: { id?: number } | undefined;
  EditMedication: { id: number };
  MedicationDetail: { id: number };
  Pin: { mode: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

type AppState = 'loading' | 'pin-create' | 'pin-unlock' | 'locked' | 'profile-locked' | 'main';

function MainTabs() {
  const { colors } = useTheme();
  return (
<Tab.Navigator screenOptions={({ route }) => ({
      headerShown: false,
      tabBarButton: (props: any) => <TouchableOpacity {...props} activeOpacity={1} />,
      tabBarIcon: ({ focused, color, size }) => {
        const map: Record<string, keyof typeof Ionicons.glyphMap> = {
          Home: focused ? 'home' : 'home-outline',
          Profile: focused ? 'person' : 'person-outline',
          Settings: focused ? 'settings' : 'settings-outline',
        };
        return <Ionicons name={map[route.name]} size={size} color={color} />;
      },
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.textSecondary,
      tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
    })}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

function PinModal({ route, navigation }: { route: any; navigation: any }) {
  const mode = route?.params?.mode || 'unlock';
  return (
    <PinScreen
      mode={mode}
      onSuccess={(result) => {
        if (result === 'cancel') {
          navigation.goBack();
        } else if (result === 'resetApp') {
          clearAllData().then(() => {});
        } else {
          navigation.goBack();
        }
      }}
    />
  );
}

function MainNavigator() {
  const { colors } = useTheme();
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { fontWeight: '600' },
        contentStyle: { backgroundColor: colors.bg },
      }}>
        <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="AddMedication" component={AddMedicationScreen} options={{ title: 'Add Medication' }} />
        <Stack.Screen name="EditMedication" component={EditMedicationScreen} options={{ title: 'Edit Medication' }} />
        <Stack.Screen name="MedicationDetail" component={MedicationDetailScreen} options={{ title: 'Details' }} />
        <Stack.Group screenOptions={{ presentation: 'modal' }}>
          <Stack.Screen name="Pin" component={PinModal} options={{ title: 'PIN Code' }} />
        </Stack.Group>
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function LoadingScreen() {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

function AppContent() {
  const { colors, isDark } = useTheme();
  const [appState, setAppState] = useState<AppState>('loading');

  useEffect(() => { init(); }, []);

  const init = async () => {
    const pin = await hasPin();
    const attempts = await getAttempts();
    if (!pin) {
      setAppState('main');
    } else if (attempts >= MAX_ATTEMPTS) {
      setAppState('locked');
    } else {
      setAppState('pin-unlock');
    }
  };

  const handlePinSuccess = (result?: string) => {
    if (result === 'resetApp') {
      setAppState('main');
    } else if (result === 'viewProfile') {
      setAppState('profile-locked');
    } else {
      setAppState('main');
    }
  };

  if (appState === 'loading') {
    return <LoadingScreen />;
  }

  if (appState === 'locked') {
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <PinScreen key="locked" mode="unlock" onSuccess={handlePinSuccess} />
      </View>
    );
  }

  if (appState === 'pin-create' || appState === 'pin-unlock') {
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <PinScreen
          key={appState}
          mode={appState === 'pin-create' ? 'create' : 'unlock'}
          onSuccess={handlePinSuccess}
        />
      </View>
    );
  }

  if (appState === 'profile-locked') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={{ paddingTop: 60, paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => setAppState('pin-unlock')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="arrow-back" size={22} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '600' }}>Back to PIN</Text>
          </TouchableOpacity>
        </View>
        <ProfileScreen route={{ params: { locked: true } }} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <MainNavigator />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AlertProvider>
        <AppContent />
      </AlertProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
