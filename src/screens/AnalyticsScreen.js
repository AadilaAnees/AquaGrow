import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ref, onValue, update } from 'firebase/database';
import { auth, database } from '../firebaseConfig';

export default function AnalyticsScreen({ navigation }) {
  // State for live sensor data
  const [sensors, setSensors] = useState({ ph: 0, temp: 0, humidity: 0, tds: 0 });
  
  // State for the Hardware Controls
  const [controls, setControls] = useState({
    aiEnabled: false,
    lightEnabled: false,
    pumpEnabled: false
  });

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    const uid = user.uid;

    // 1. Listen for Live Sensors
    const sensorsRef = ref(database, `users/${uid}/sensors`);
    const unsubscribeSensors = onValue(sensorsRef, (snapshot) => {
      if (snapshot.exists()) {
        setSensors(snapshot.val());
      }
    });

    // 2. Listen for Live Controls (Two-Way Sync)
    const controlsRef = ref(database, `users/${uid}/controls`);
    const unsubscribeControls = onValue(controlsRef, (snapshot) => {
      if (snapshot.exists()) {
        setControls(snapshot.val());
      } else {
        // Safety net: if the folder doesn't exist, create it with defaults
        update(ref(database), {
          [`users/${uid}/controls`]: { aiEnabled: false, lightEnabled: false, pumpEnabled: false }
        });
      }
    });

    return () => {
      unsubscribeSensors();
      unsubscribeControls();
    };
  }, []);

  // Function to update Firebase when you flip a switch
  const handleToggle = (settingKey, currentValue) => {
    const user = auth.currentUser;
    if (!user) return;

    // We flip the current value (if true, make false. if false, make true)
    const newValue = !currentValue; 
    
    const controlsRef = ref(database, `users/${user.uid}/controls`);
    update(controlsRef, {
      [settingKey]: newValue
    }).catch((error) => {
      Alert.alert('Error updating hardware', error.message);
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Analytics & Control</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {/* --- LIVE HARDWARE CONTROLS --- */}
        <Text style={styles.sectionTitle}>System Controls</Text>
        <View style={styles.controlPanel}>
          
          <View style={styles.controlRow}>
            <View style={styles.controlIconText}>
              <Ionicons name="hardware-chip-outline" size={24} color={controls.aiEnabled ? "#84CC16" : "#8E8E93"} />
              <Text style={styles.controlLabel}>AI Nutrient Dosing</Text>
            </View>
            <Switch 
              value={controls.aiEnabled} 
              onValueChange={() => handleToggle('aiEnabled', controls.aiEnabled)}
              trackColor={{ false: '#E5E5EA', true: '#B4E63B' }}
              thumbColor={controls.aiEnabled ? '#84CC16' : '#FFF'}
            />
          </View>
          
          <View style={styles.divider} />

          <View style={styles.controlRow}>
            <View style={styles.controlIconText}>
              <Ionicons name="sunny-outline" size={24} color={controls.lightEnabled ? "#F59E0B" : "#8E8E93"} />
              <Text style={styles.controlLabel}>Grow Lights (Override)</Text>
            </View>
            <Switch 
              value={controls.lightEnabled} 
              onValueChange={() => handleToggle('lightEnabled', controls.lightEnabled)}
              trackColor={{ false: '#E5E5EA', true: '#FCD34D' }}
              thumbColor={controls.lightEnabled ? '#F59E0B' : '#FFF'}
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.controlRow}>
            <View style={styles.controlIconText}>
              <Ionicons name="water-outline" size={24} color={controls.pumpEnabled ? "#3B82F6" : "#8E8E93"} />
              <Text style={styles.controlLabel}>Water Pump (Override)</Text>
            </View>
            <Switch 
              value={controls.pumpEnabled} 
              onValueChange={() => handleToggle('pumpEnabled', controls.pumpEnabled)}
              trackColor={{ false: '#E5E5EA', true: '#93C5FD' }}
              thumbColor={controls.pumpEnabled ? '#3B82F6' : '#FFF'}
            />
          </View>

        </View>

        {/* --- LIVE SENSOR READINGS --- */}
        <Text style={[styles.sectionTitle, { marginTop: 30 }]}>Live Sensor Data</Text>
        <View style={styles.sensorGrid}>
          
          <View style={styles.sensorCard}>
            <Ionicons name="thermometer-outline" size={28} color="#FF6B6B" />
            <Text style={styles.sensorValue}>{sensors.temp > 0 ? sensors.temp : '--'}°C</Text>
            <Text style={styles.sensorLabel}>Water Temp</Text>
          </View>
          
          <View style={styles.sensorCard}>
            <Ionicons name="water-outline" size={28} color="#4ADE80" />
            <Text style={styles.sensorValue}>{sensors.ph > 0 ? sensors.ph : '--'}</Text>
            <Text style={styles.sensorLabel}>pH Level</Text>
          </View>

          <View style={styles.sensorCard}>
            <Ionicons name="cloud-outline" size={28} color="#60A5FA" />
            <Text style={styles.sensorValue}>{sensors.humidity > 0 ? sensors.humidity : '--'}%</Text>
            <Text style={styles.sensorLabel}>Humidity</Text>
          </View>

          <View style={styles.sensorCard}>
            <Ionicons name="flask-outline" size={28} color="#A78BFA" />
            <Text style={styles.sensorValue}>{sensors.tds > 0 ? sensors.tds : '--'}</Text>
            <Text style={styles.sensorLabel}>TDS (ppm)</Text>
          </View>

        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  header: { paddingHorizontal: 20, paddingVertical: 15 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#1C1C1E' },
  scrollContent: { padding: 20, paddingBottom: 100 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C1E', marginBottom: 15 },
  
  // Control Panel Styles
  controlPanel: { backgroundColor: '#FFF', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: '#F2F2F7' },
  controlRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  controlIconText: { flexDirection: 'row', alignItems: 'center' },
  controlLabel: { fontSize: 16, fontWeight: '600', color: '#1C1C1E', marginLeft: 15 },
  divider: { height: 1, backgroundColor: '#F2F2F7', marginVertical: 5 },

  // Sensor Grid Styles
  sensorGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  sensorCard: { width: '48%', backgroundColor: '#FFF', borderRadius: 20, padding: 20, marginBottom: 15, borderWidth: 1, borderColor: '#F2F2F7', alignItems: 'center' },
  sensorValue: { fontSize: 24, fontWeight: '800', color: '#1C1C1E', marginTop: 10, marginBottom: 5 },
  sensorLabel: { fontSize: 12, fontWeight: '700', color: '#8E8E93' },
});