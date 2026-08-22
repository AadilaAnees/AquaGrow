import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import AddPodScreen from './src/screens/AddPodScreen';

// Import all screens
import HomeScreen from './src/screens/HomeScreen';
import MyPodsScreen from './src/screens/MyPodsScreen';
import AnalyticsScreen from './src/screens/AnalyticsScreen';
import CommunityScreen from './src/screens/CommunityScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import DeviceControlScreen from './src/screens/DeviceControlScreen'; // <-- MQTT controls

// MQTT: wrap the whole app so all screens share one MQTT connection
import { MqttProvider } from './src/context/MqttContext';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// ─────────────────────────────────────────────
// Configure how notifications are presented
// when the app is in the FOREGROUND.
// ─────────────────────────────────────────────
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge:  false,
  }),
});

// ─────────────────────────────────────────────
// Request permission from the OS (Android / iOS)
// ─────────────────────────────────────────────
async function requestNotificationPermission() {
  if (!Device.isDevice) {
    // Simulators / emulators do not support local push notifications.
    console.log('[Notifications] Running on simulator – skipping permission request.');
    return;
  }

  if (Platform.OS === 'android') {
    // On Android 13+ (API 33) explicit runtime permission is required.
    await Notifications.setNotificationChannelAsync('aquagrow-alerts', {
      name:       'AquaGrow Sensor Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      sound:      'default',
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.warn('[Notifications] Permission not granted – alerts will be suppressed.');
  } else {
    console.log('[Notifications] Permission granted.');
  }
}

// 1. Extract your Tab Navigator into its own component
function MainTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopWidth: 0,
          elevation: 10,
          height: 80,
        },
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Pods') iconName = focused ? 'leaf' : 'leaf-outline';
          else if (route.name === 'Analytics') iconName = focused ? 'bar-chart' : 'bar-chart-outline';
          else if (route.name === 'Community') iconName = focused ? 'people' : 'people-outline';

          return <Ionicons name={iconName} size={28} color={focused ? '#000000' : '#8E8E93'} />;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Pods" component={MyPodsScreen} />
      <Tab.Screen name="Analytics" component={AnalyticsScreen} />
      <Tab.Screen name="Community" component={CommunityScreen} />
    </Tab.Navigator>
  );
}

// 2. Wrap everything in MqttProvider so all screens share one MQTT connection,
//    then inside the Stack Navigator for navigation.
export default function App() {
  // Request notification permission once on app startup
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  return (
    // MqttProvider sits outside NavigationContainer so the MQTT connection is
    // established immediately on app start, before any screen renders.
    <MqttProvider>
      <NavigationContainer>
        <Stack.Navigator 
          initialRouteName="Welcome"
          screenOptions={{ headerShown: false }}
        >
          <Stack.Screen name="Welcome" component={WelcomeScreen} />
          <Stack.Screen name="MainTabs" component={MainTabNavigator} />
          <Stack.Screen name="AddPod" component={AddPodScreen} />
          {/* MQTT device control screen – accessible from Home and Pods screens */}
          <Stack.Screen name="DeviceControl" component={DeviceControlScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </MqttProvider>
  );
}