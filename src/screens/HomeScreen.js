import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { onAuthStateChanged, signOut } from 'firebase/auth';
import { ref, onValue, update } from 'firebase/database';
import { auth, database } from '../firebaseConfig';

// MQTT: import the shared context hook (connected once in App.js via MqttProvider)
import { useMqtt } from '../context/MqttContext';

const calculatePodHealth = (liveSensors) => {
  let score = 100;
  if (liveSensors.temp < 20 || liveSensors.temp > 25) score -= 15;
  if (liveSensors.ph < 5.5 || liveSensors.ph > 6.5) score -= 20;
  if (liveSensors.humidity < 45 || liveSensors.humidity > 60) score -= 10;
  return Math.max(0, score);
};

export default function HomeScreen({ navigation }) {
  // Added 'streak' to the default state
  const [userData, setUserData] = useState({ email: 'Loading...', xp: 0, level: 'Loading...', streak: 0 });
  const [featuredPod, setFeaturedPod] = useState(null);

  // MQTT: pull live sensor readings & connection status from shared context
  // sensorData replaces the old Firebase sensors listener
  const { sensorData, deviceStatus, mqttStatus } = useMqtt();

  // Alias for readability in JSX (mirrors the old `sensors` shape)
  const sensors = {
    ph:   sensorData.ph   ?? 0,
    temp: sensorData.temp ?? 0,
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        const uid = user.uid;

        // 1. Fetch User Profile Data (Now grabs streak)
        const userRef = ref(database, `users/${uid}`);
        onValue(userRef, (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.val();
            setUserData({ 
              email: data.email || '', 
              xp: data.xp || 0, 
              level: data.level || 'Novice',
              streak: data.streak || 0 // Defaults to 0 if they just signed up
            });
            // --- NEW: STREAK MATH ---
            const today = new Date().setHours(0, 0, 0, 0); // Midnight today
            const lastLogin = data.lastLoginDate ? new Date(data.lastLoginDate).setHours(0, 0, 0, 0) : 0;
            const msInADay = 1000 * 60 * 60 * 24;

            // If they have never logged in before (just signed up)
            if (lastLogin === 0) {
              update(userRef, { streak: 1, lastLoginDate: Date.now() });
              setUserData(prev => ({ ...prev, streak: 1 })); // <-- Instantly updates UI
            } else {
              const daysSinceLastLogin = Math.round((today - lastLogin) / msInADay);
              
              if (daysSinceLastLogin === 1) {
                // Logged in exactly the next day!
                const newStreak = (data.streak || 0) + 1;
                update(userRef, { streak: newStreak, lastLoginDate: Date.now() });
                setUserData(prev => ({ ...prev, streak: newStreak })); // <-- Instantly updates UI
              } else if (daysSinceLastLogin > 1) {
                // Missed a day! 
                update(userRef, { streak: 1, lastLoginDate: Date.now() });
                setUserData(prev => ({ ...prev, streak: 1 })); // <-- Instantly updates UI
              }
              // If daysSinceLastLogin === 0, they already opened the app today. Do nothing!
            }
          }
        }, { onlyOnce: true }); // We use { onlyOnce: true } so it doesn't get stuck in a loop when it updates itself!
         

        // 2. Fetch Pods & Find the one Closest to Harvest
        const podsRef = ref(database, `users/${uid}/pods`);
        onValue(podsRef, (snapshot) => {
          if (snapshot.exists()) {
            const podsData = snapshot.val();
            const msInADay = 1000 * 60 * 60 * 24;

            const podsArray = Object.keys(podsData).map(key => {
              const podData = podsData[key];
              
              // Calculate true stage based on plantedAt timestamp
              let calculatedStage = 'Planted';
              if (podData.plantedAt) {
                const daysPassed = (Date.now() - podData.plantedAt) / msInADay;
                if (daysPassed >= 30) calculatedStage = 'Harvest';
                else if (daysPassed >= 14) calculatedStage = 'Active';
                else if (daysPassed >= 7) calculatedStage = 'Seedling';
              }

              return { id: key, ...podData, stage: calculatedStage };
            });
            
            // Helper function to rank growth stages
            const getStageRank = (stage) => {
              if (stage === 'Harvest') return 4;
              if (stage === 'Active') return 3;
              if (stage === 'Seedling') return 2;
              return 1; // Planted
            };

            // Sort the array: Highest stage first. If tied, highest health first.
            podsArray.sort((a, b) => {
              const rankA = getStageRank(a.stage);
              const rankB = getStageRank(b.stage);
              if (rankB !== rankA) return rankB - rankA; 
              return (b.healthPercentage || 0) - (a.healthPercentage || 0); 
            });

            // Feature the absolute top pod
            setFeaturedPod(podsArray[0]);
          } else {
            setFeaturedPod(null);
          }
        });

        // 3. Sensor data now comes from MQTT (see useMqtt() above).
        //    We still log historical snapshots to Firebase for AI training,
        //    but we do that in a separate useEffect that watches sensorData.
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // --- AI GROUNDWORK: Log MQTT sensor data to Firebase history ---
  // Runs whenever new sensor data arrives over MQTT so we preserve
  // the historical log for future AI/analytics without polling Firebase.
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    const uid = user.uid;

    const { temp, ph } = sensorData;
    if (temp > 0 && ph > 0) {
      update(ref(database), {
        [`users/${uid}/history/${Date.now()}`]: {
          temp,
          ph,
          timestamp: Date.now(),
        },
      });
    }
  // We intentionally only run this when sensorData changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensorData]);

  const handleLogout = () => {
    signOut(auth).then(() => {
      navigation.replace('Welcome');
    }).catch((error) => {
      Alert.alert('Error logging out', error.message);
    });
  };

  const displayName = userData.email && userData.email.includes('@') 
    ? userData.email.split('@')[0] 
    : 'Grower';

    // --- NEW: Calculate Level and Progress dynamically based on XP ---
  const getLevelInfo = (xp) => {
    if (xp >= 5000) return { title: 'Master Gardener', min: 5000, max: 10000 };
    if (xp >= 2000) return { title: 'Advanced Grower', min: 2000, max: 5000 };
    if (xp >= 500) return { title: 'Apprentice', min: 500, max: 2000 };
    return { title: 'Novice Planter', min: 0, max: 500 };
  };

  

  // Calculate Level and Progress
  const levelData = getLevelInfo(userData.xp);
  const progressPercent = Math.min(((userData.xp - levelData.min) / (levelData.max - levelData.min)) * 100, 100);

  // Calculate the live health score
  const dynamicHealth = calculatePodHealth(sensors);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {/* HEADER */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Good morning,</Text>
            <Text style={styles.name}>
              {displayName.charAt(0).toUpperCase() + displayName.slice(1)}
            </Text>
            {/* MQTT status pill – shows live connection state */}
            <MqttStatusPill mqttStatus={mqttStatus} deviceStatus={deviceStatus} />
          </View>
          <View style={styles.headerIcons}>
            {/* Device control shortcut button */}
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => navigation.navigate('DeviceControl')}
            >
              <Ionicons name="hardware-chip-outline" size={22} color="#000" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={24} color="#000" />
            </TouchableOpacity>
            <Image 
              source={{ uri: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?ixlib=rb-4.0.3&auto=format&fit=crop&w=150&q=80' }} 
              style={styles.profilePic} 
            />
          </View>
        </View>

        {/* STREAK & XP */}
        <View style={styles.streakContainer}>
          <View style={styles.streakHeader}>
            <View style={styles.streakLeft}>
              <Ionicons name="flame" size={20} color={userData.streak > 0 ? "#FF6B6B" : "#D1D1D6"} />
              <Text style={styles.streakText}>{userData.streak} Day Streak</Text>
            </View>
            <View style={styles.streakRight}>
              {/* Updated to show progress to the NEXT level */}
              <Text style={styles.xpText}>{userData.xp} / {levelData.max} XP</Text>
              <View style={styles.levelBadge}>
                {/* Dynamically display the title we calculated */}
                <Text style={styles.levelText}>{levelData.title}</Text>
              </View>
            </View>
          </View>
          <View style={styles.progressBarBackground}>
            {/* Dynamically fill the bar based on exact percentage */}
            <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
          </View>
        </View>

        {/* DYNAMIC FEATURED CARD */}
        {featuredPod ? (
          <View style={styles.featuredCard}>
            <Image source={{ uri: featuredPod.imageUrl }} style={styles.featuredImage} />
            <View style={styles.featuredOverlay}>
              <Text style={styles.featuredTitle}>{featuredPod.name}</Text>
              <View style={styles.badgesContainer}>
                <View style={styles.dayBadge}><Text style={styles.badgeText}>Stage: {featuredPod.stage}</Text></View>
                <View style={[styles.statusBadge, { backgroundColor: dynamicHealth > 50 ? '#84CC16' : '#F59E0B' }]}>
                  <Text style={styles.statusText}>{dynamicHealth >= 85 ? 'Flourishing' : dynamicHealth >= 50 ? 'Needs Attention' : 'Critical'}</Text>
                </View>
              </View>
              
              <View style={styles.statsContainer}>
                <View>
                  <Text style={styles.statLabel}>HEALTH</Text>
                  <Text style={styles.statValue}>{dynamicHealth}%</Text>
                </View>
                <View style={{ marginLeft: 20 }}>
                  <Text style={styles.statLabel}>LOCATION</Text>
                  <Text style={styles.statValue}>{featuredPod.location}</Text>
                </View>
              </View>
              
              <View style={styles.progressContainer}>
                <View style={styles.harvestProgressBarBackground}>
                  <View style={[styles.harvestProgressBarFill, { width: `${featuredPod.healthPercentage}%` }]} />
                </View>
                <Text style={styles.harvestText}>Track progress in My Pods</Text>
              </View>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.emptyFeaturedCard} onPress={() => navigation.navigate('Pods')}>
            <Ionicons name="leaf-outline" size={48} color="#D1D1D6" />
            <Text style={styles.emptyCardTitle}>No Pods Planted</Text>
            <Text style={styles.emptyCardSub}>Tap to visit your nursery and add a plant.</Text>
          </TouchableOpacity>
        )}

        {/* DYNAMIC POD HEALTH */}
        <Text style={styles.sectionTitle}>Pod Health</Text>
        <View style={styles.healthRow}>
          <View style={styles.healthCard}>
            <Ionicons name="water-outline" size={24} color="#333" />
            <Text style={styles.healthLabel}>PH LEVEL</Text>
            <Text style={styles.healthValue}>{sensorData.ph != null ? sensorData.ph : '--'}</Text>
          </View>
          <View style={styles.healthCard}>
            <Ionicons name="thermometer-outline" size={24} color="#333" />
            <Text style={styles.healthLabel}>TEMP</Text>
            <Text style={styles.healthValue}>{sensorData.temp != null ? `${sensorData.temp}°C` : '--'}</Text>
          </View>
          <View style={styles.healthCard}>
            <Ionicons name="water" size={24} color="#333" />
            <Text style={styles.healthLabel}>WATER</Text>
            <Text style={[styles.healthValue, {color: '#84CC16'}]}>Full</Text>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── MQTT Status Pill (inline component) ───────────────────────────────────
function MqttStatusPill({ mqttStatus, deviceStatus }) {
  let label, bgColor, textColor;

  if (mqttStatus === 'connected' && deviceStatus === 'online') {
    label = '● Device Online';      bgColor = '#F0FDF4';  textColor = '#16A34A';
  } else if (mqttStatus === 'connected' && deviceStatus === 'unknown') {
    label = '◎ Broker Connected';   bgColor = '#EFF6FF';  textColor = '#2563EB';
  } else if (mqttStatus === 'connecting') {
    label = '⏳ Connecting…';       bgColor = '#FFFBEB';  textColor = '#D97706';
  } else if (deviceStatus === 'offline') {
    label = '● Device Offline';     bgColor = '#FEF2F2';  textColor = '#DC2626';
  } else {
    label = '○ MQTT Disconnected';  bgColor = '#F2F2F7';  textColor = '#8E8E93';
  }

  return (
    <View style={{ backgroundColor: bgColor, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start', marginTop: 4 }}>
      <Text style={{ fontSize: 10, fontWeight: '700', color: textColor }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  scrollContent: { padding: 20, paddingBottom: 100 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
  greeting: { fontSize: 16, color: '#8E8E93' },
  name: { fontSize: 28, fontWeight: '900', color: '#1C1C1E' },
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  profilePic: { width: 44, height: 44, borderRadius: 22 },
  streakContainer: { marginBottom: 25 },
  streakHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  streakLeft: { flexDirection: 'row', alignItems: 'center' },
  streakText: { fontSize: 16, fontWeight: '700', marginLeft: 5 },
  streakRight: { flexDirection: 'row', alignItems: 'center' },
  xpText: { fontSize: 12, color: '#8E8E93', marginRight: 10 },
  levelBadge: { backgroundColor: '#1C1C1E', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  levelText: { color: '#FFF', fontSize: 10, fontWeight: 'bold' },
  progressBarBackground: { height: 6, backgroundColor: '#E5E5EA', borderRadius: 3, width: '100%' },
  progressBarFill: { height: 6, backgroundColor: '#84CC16', borderRadius: 3 },
  featuredCard: { height: 220, borderRadius: 24, overflow: 'hidden', marginBottom: 25 },
  featuredImage: { width: '100%', height: '100%', position: 'absolute' },
  featuredOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', padding: 20, justifyContent: 'flex-end' },
  featuredTitle: { color: '#FFF', fontSize: 24, fontWeight: '800', marginBottom: 10 },
  badgesContainer: { flexDirection: 'row', marginBottom: 15 },
  dayBadge: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15, marginRight: 8 },
  badgeText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  statusBadge: { backgroundColor: '#84CC16', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15 },
  statusText: { color: '#1C1C1E', fontSize: 12, fontWeight: 'bold' },
  statsContainer: { flexDirection: 'row', marginBottom: 15 },
  statLabel: { color: '#E5E5EA', fontSize: 10, fontWeight: 'bold', marginBottom: 2 },
  statValue: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  progressContainer: { width: '100%' },
  harvestProgressBarBackground: { height: 6, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 3, width: '100%', marginBottom: 5 },
  harvestProgressBarFill: { height: 6, backgroundColor: '#84CC16', borderRadius: 3 },
  harvestText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  emptyFeaturedCard: { height: 220, borderRadius: 24, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center', marginBottom: 25 },
  emptyCardTitle: { fontSize: 18, fontWeight: '700', color: '#1C1C1E', marginTop: 15 },
  emptyCardSub: { fontSize: 14, color: '#8E8E93', marginTop: 5 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C1E', marginBottom: 15 },
  healthRow: { flexDirection: 'row', justifyContent: 'space-between' },
  healthCard: { width: '31%', backgroundColor: '#FFF', padding: 15, borderRadius: 16, borderWidth: 1, borderColor: '#F2F2F7', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5 },
  healthLabel: { fontSize: 10, color: '#8E8E93', fontWeight: 'bold', marginTop: 10, marginBottom: 2 },
  healthValue: { fontSize: 16, fontWeight: '800', color: '#1C1C1E' },
});