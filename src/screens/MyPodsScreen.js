import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  Image, 
  TouchableOpacity, 
  ActivityIndicator,
  ActionSheetIOS, // <-- For the iOS popup menu
  Alert          // <-- For confirmation dialogs
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

// Import Firebase tools
import { ref, onValue, remove, get, update } from 'firebase/database';
import { auth, database } from '../firebaseConfig';

// MQTT: live sensor data and device presence come from the shared MQTT context
import { useMqtt } from '../context/MqttContext';

export default function MyPodsScreen({ navigation }) {
  const [pods, setPods] = useState([]);
  const [loading, setLoading] = useState(true);

  // MQTT: ecosystem readings now come from the shared MQTT hook,
  // replacing the old Firebase onValue(sensorsRef) listener
  const { sensorData, deviceStatus, mqttStatus } = useMqtt();

  // Derive ecosystem values from MQTT (nullish-coalesce to 0 for display logic)
  const ecosystem = {
    ph:   sensorData.ph   ?? 0,
    temp: sensorData.temp ?? 0,
  };

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    const uid = user.uid;

    const podsRef = ref(database, `users/${uid}/pods`);
    const unsubscribePods = onValue(podsRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        
        // --- NEW TIME-BASED MATH ---
        const msInADay = 1000 * 60 * 60 * 24;
        
        const podsArray = Object.keys(data).map(key => {
          const podData = data[key];
          
          // Calculate true stage based on plantedAt timestamp
          let calculatedStage = 'Planted';
          if (podData.plantedAt) {
            const daysPassed = (Date.now() - podData.plantedAt) / msInADay;
            if (daysPassed >= 30) calculatedStage = 'Harvest';
            else if (daysPassed >= 14) calculatedStage = 'Active';
            else if (daysPassed >= 7) calculatedStage = 'Seedling';
          }

          return {
            id: key,
            ...podData,
            stage: calculatedStage // Overrides the static database string!
          };
        });
        // -----------------------------

        setPods(podsArray);
      } else {
        setPods([]); 
      }
      setLoading(false);
    });

    // MQTT handles ecosystem sensor data – no Firebase sensor listener needed here

    return () => {
      unsubscribePods();
    };
  }, []);

  // --- NEW: Function to handle deleting a pod ---
  const handlePodOptions = (pod) => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ['Cancel', 'Harvest Pod', 'Delete Pod'],
        destructiveButtonIndex: 2, // Makes "Delete" red
        cancelButtonIndex: 0,
        title: `Manage ${pod.name}`,
        message: 'What would you like to do with this pod?'
      },
      (buttonIndex) => {
        if (buttonIndex === 1) {
          // Harvest option triggers the XP function
          harvestPodAndAddXP(pod);
        } else if (buttonIndex === 2) {
          // Delete option
          Alert.alert(
            'Delete Pod',
            `Are you sure you want to delete ${pod.name}? This cannot be undone.`,
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => deletePodFromFirebase(pod.id, 'Pod deleted.') }
            ]
          );
        }
      }
    );
  };

  const harvestPodAndAddXP = async (pod) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      // 1. Get the user's current XP
      const userRef = ref(database, `users/${user.uid}`);
      const snapshot = await get(userRef);
      const currentXP = snapshot.exists() ? (snapshot.val().xp || 0) : 0;

      // 2. Add 500 XP to their profile
      await update(userRef, { xp: currentXP + 500 });

      // 3. Remove the harvested pod from the database
      const podRef = ref(database, `users/${user.uid}/pods/${pod.id}`);
      await remove(podRef);

      Alert.alert('Harvest Successful! 🍅', 'You earned 500 XP! Check your Home Screen for your new rank.');
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  };

  // Helper function to actually remove the data from Firebase
  const deletePodFromFirebase = (podId, successMessage) => {
    const user = auth.currentUser;
    if (!user) return;

    // Point exactly to this one specific pod
    const podRef = ref(database, `users/${user.uid}/pods/${podId}`);
    
    // Call the Firebase remove function
    remove(podRef)
      .then(() => {
        Alert.alert('Success', successMessage);
      })
      .catch((error) => {
        Alert.alert('Error', error.message);
      });
  };

  const renderTimeline = (activeStage) => {
    const stages = ['Planted', 'Seedling', 'Active', 'Harvest'];
    const activeIndex = stages.indexOf(activeStage);

    return (
      <View style={styles.timelineContainer}>
        <View style={styles.timelineLine} />
        {stages.map((stage, index) => {
          const isActive = index === activeIndex;
          const isPassed = index < activeIndex;
          return (
            <View key={stage} style={styles.timelineStep}>
              <View style={[styles.timelineDot, isActive && styles.timelineDotActive, isPassed && styles.timelineDotPassed]} />
              <Text style={[styles.timelineText, isActive && styles.timelineTextActive]}>{stage}</Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Pods</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {loading ? (
          <ActivityIndicator size="large" color="#84CC16" style={{ marginTop: 50 }} />
        ) : pods.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="leaf-outline" size={48} color="#D1D1D6" />
            <Text style={styles.emptyText}>No pods planted yet.</Text>
            <Text style={styles.emptySubText}>Tap the + button to add your first plant.</Text>
          </View>
        ) : (
          pods.map((pod) => (
            <View key={pod.id} style={styles.podCard}>
              <View style={styles.imageContainer}>
                <Image source={{ uri: pod.imageUrl || 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=800' }} style={styles.podImage} />
                <View style={[styles.imageBadge, { backgroundColor: pod.healthPercentage > 50 ? '#B4E63B' : '#F2F2F7' }]}>
                  <Text style={[styles.badgeTextDark, { color: pod.healthPercentage > 50 ? '#1C1C1E' : '#8E8E93' }]}>
                    {pod.healthPercentage > 50 ? 'Optimal Growth' : 'Needs Attention'}
                  </Text>
                </View>
                <View style={[styles.percentageBadge, { backgroundColor: pod.healthPercentage > 50 ? '#4ADE80' : '#F2F2F7' }]}>
                  <Text style={styles.percentageText}>{pod.healthPercentage}%</Text>
                </View>
              </View>
              
              <View style={styles.podDetails}>
                <View style={styles.podHeaderRow}>
                  <View>
                    <Text style={styles.podTitle}>{pod.name}</Text>
                    <Text style={styles.podLocation}>Pod Location : {pod.location}</Text>
                  </View>
                  {/* --- NEW: Wired up the ellipsis button --- */}
                  <TouchableOpacity onPress={() => handlePodOptions(pod)}>
                    <Ionicons name="ellipsis-vertical" size={20} color="#8E8E93" />
                  </TouchableOpacity>
                </View>
                {renderTimeline(pod.stage)}
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>Ecosystem Health</Text>

        {/* MQTT device status badge */}
        <View style={styles.deviceStatusRow}>
          <View style={[
            styles.deviceStatusBadge,
            {
              backgroundColor:
                deviceStatus === 'online'  ? '#F0FDF4' :
                deviceStatus === 'offline' ? '#FEF2F2' : '#F2F2F7',
              borderColor:
                deviceStatus === 'online'  ? '#22C55E' :
                deviceStatus === 'offline' ? '#EF4444' : '#E5E5EA',
            }
          ]}>
            <Ionicons
              name="hardware-chip-outline"
              size={13}
              color={
                deviceStatus === 'online'  ? '#16A34A' :
                deviceStatus === 'offline' ? '#DC2626' : '#8E8E93'
              }
            />
            <Text style={[
              styles.deviceStatusText,
              {
                color:
                  deviceStatus === 'online'  ? '#16A34A' :
                  deviceStatus === 'offline' ? '#DC2626' : '#8E8E93',
              }
            ]}>
              {deviceStatus === 'online'  ? 'ESP32 Online' :
               deviceStatus === 'offline' ? 'ESP32 Offline' :
               mqttStatus === 'connecting' ? 'Connecting…' : 'MQTT Off'}
            </Text>
          </View>
          {/* Tap to open full device control screen */}
          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => navigation.navigate('DeviceControl')}
          >
            <Ionicons name="settings-outline" size={14} color="#1C1C1E" />
            <Text style={styles.controlButtonText}>Control Device</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.healthRow}>
          <View style={styles.healthCard}>
            <View style={styles.healthIconRow}>
              <Ionicons name="water-outline" size={20} color="#333" />
              <View style={[styles.statusDot, { backgroundColor: ecosystem.ph > 0 ? '#4ADE80' : '#E5E5EA' }]} />
            </View>
            <Text style={styles.healthValue}>{ecosystem.ph > 0 ? ecosystem.ph : '--'} pH</Text>
            <Text style={styles.healthLabel}>WATER QUALITY</Text>
          </View>
          <View style={styles.healthCard}>
            <View style={styles.healthIconRow}>
              <Ionicons name="thermometer-outline" size={20} color="#333" />
              <View style={[styles.statusDot, { backgroundColor: ecosystem.temp > 0 ? '#FB923C' : '#E5E5EA' }]} />
            </View>
            <Text style={styles.healthValue}>{ecosystem.temp > 0 ? `${ecosystem.temp}°C` : '--'}</Text>
            <Text style={styles.healthLabel}>AMBIENT TEMP</Text>
          </View>
        </View>
        
      </ScrollView>

      <TouchableOpacity style={styles.fab} onPress={() => navigation.navigate('AddPod')}>
        <Ionicons name="add" size={32} color="#FFF" />
      </TouchableOpacity>

    </SafeAreaView>
  );
}

// Keep your existing styles
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15 },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#1C1C1E' },
  scrollContent: { padding: 20, paddingBottom: 100 },
  emptyState: { alignItems: 'center', paddingVertical: 50 },
  emptyText: { fontSize: 18, fontWeight: '700', color: '#1C1C1E', marginTop: 15 },
  emptySubText: { fontSize: 14, color: '#8E8E93', marginTop: 5 },
  podCard: { backgroundColor: '#FFF', borderRadius: 24, marginBottom: 25, overflow: 'hidden', borderWidth: 1, borderColor: '#F2F2F7' },
  imageContainer: { height: 180, width: '100%', position: 'relative' },
  podImage: { width: '100%', height: '100%' },
  imageBadge: { position: 'absolute', top: 15, left: 15, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  badgeTextDark: { fontSize: 12, fontWeight: '700' },
  percentageBadge: { position: 'absolute', bottom: 15, right: 15, width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
  percentageText: { color: '#1C1C1E', fontWeight: '800', fontSize: 14 },
  podDetails: { padding: 20 },
  podHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  podTitle: { fontSize: 18, fontWeight: '800', color: '#1C1C1E', marginBottom: 4 },
  podLocation: { fontSize: 13, color: '#8E8E93' },
  timelineContainer: { flexDirection: 'row', justifyContent: 'space-between', position: 'relative', marginTop: 10 },
  timelineLine: { position: 'absolute', top: 5, left: 10, right: 10, height: 2, backgroundColor: '#E5E5EA', zIndex: 0 },
  timelineStep: { alignItems: 'center', zIndex: 1 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#E5E5EA', marginBottom: 8 },
  timelineDotPassed: { backgroundColor: '#1C1C1E' },
  timelineDotActive: { backgroundColor: '#84CC16', borderWidth: 2, borderColor: '#FFF', width: 14, height: 14, borderRadius: 7 },
  timelineText: { fontSize: 10, color: '#8E8E93', fontWeight: '600' },
  timelineTextActive: { color: '#84CC16', fontWeight: '800' },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#1C1C1E', marginTop: 10, marginBottom: 15 },
  healthRow: { flexDirection: 'row', justifyContent: 'space-between' },
  healthCard: { width: '48%', backgroundColor: '#FFF', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#F2F2F7' },
  healthIconRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  healthValue: { fontSize: 20, fontWeight: '800', color: '#1C1C1E', marginBottom: 4 },
  healthLabel: { fontSize: 10, fontWeight: '700', color: '#8E8E93' },
  fab: { position: 'absolute', bottom: 20, right: 20, width: 60, height: 60, backgroundColor: '#1C1C1E', borderRadius: 30, justifyContent: 'center', alignItems: 'center', elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5 },
  // MQTT device status styles
  deviceStatusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  deviceStatusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderWidth: 1 },
  deviceStatusText: { fontSize: 12, fontWeight: '700' },
  controlButton: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F2F2F7', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
  controlButtonText: { fontSize: 12, fontWeight: '700', color: '#1C1C1E' },
});