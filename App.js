import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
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