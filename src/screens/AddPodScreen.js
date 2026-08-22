import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ref, push, set } from 'firebase/database';
import { auth, database } from '../firebaseConfig';

// ─────────────────────────────────────────────
// Plant presets with sensor threshold ranges.
// thresholds shape:
//   { phMin, phMax, tdsMin, tdsMax, tempMin, tempMax, waterLevelMin }
// ─────────────────────────────────────────────
const PLANT_OPTIONS = [
  {
    id: 'basil',
    name: 'Sweet Basil',
    url: 'https://images.unsplash.com/photo-1615485925600-97237c4fc1ec?w=800',
    thresholds: { phMin: 5.5, phMax: 6.5, tdsMin: 800,  tdsMax: 1200, tempMin: 18, tempMax: 25, waterLevelMin: 20 },
  },
  {
    id: 'mint',
    name: 'Peppermint',
    url: 'https://images.unsplash.com/photo-1596781298896-bc9b7b9195d5?w=800',
    thresholds: { phMin: 6.0, phMax: 7.0, tdsMin: 700,  tdsMax: 1000, tempMin: 15, tempMax: 21, waterLevelMin: 20 },
  },
  {
    id: 'tomato',
    name: 'Cherry Tomato',
    url: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=800',
    thresholds: { phMin: 5.5, phMax: 6.5, tdsMin: 1400, tdsMax: 3500, tempMin: 20, tempMax: 27, waterLevelMin: 20 },
  },
  {
    id: 'lettuce',
    name: 'Butterhead Lettuce',
    url: 'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?w=800',
    thresholds: { phMin: 5.5, phMax: 6.0, tdsMin: 560,  tdsMax: 840,  tempMin: 15, tempMax: 22, waterLevelMin: 20 },
  },
  {
    id: 'spinach',
    name: 'Baby Spinach',
    url: 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=800',
    thresholds: { phMin: 5.5, phMax: 6.6, tdsMin: 875,  tdsMax: 1225, tempMin: 10, tempMax: 21, waterLevelMin: 20 },
  },
  {
    // Custom plant — no image URL; rendered as an icon tile
    id: 'custom',
    name: 'Custom Plant',
    url: null,
    thresholds: null, // filled in by the user via text inputs
  },
];

// Default values shown in the Custom Plant input fields
const CUSTOM_DEFAULTS = {
  phMin: '5.5', phMax: '7.0',
  tdsMin: '700', tdsMax: '1500',
  tempMin: '15', tempMax: '27',
  waterLevelMin: '20',
};

export default function AddPodScreen({ navigation }) {
  const [selectedPlant, setSelectedPlant] = useState(PLANT_OPTIONS[0]);
  const [name, setName] = useState(PLANT_OPTIONS[0].name);
  const [location, setLocation] = useState('');

  // Custom threshold inputs (only used when id === 'custom')
  const [customThresholds, setCustomThresholds] = useState(CUSTOM_DEFAULTS);

  const handleSelectPlant = (plant) => {
    setSelectedPlant(plant);
    setName(plant.name);
  };

  const updateCustom = (field, value) => {
    setCustomThresholds((prev) => ({ ...prev, [field]: value }));
  };

  // ─────────────────────────────────────────────
  // Resolve final thresholds before saving
  // ─────────────────────────────────────────────
  const resolveThresholds = () => {
    if (selectedPlant.id !== 'custom') {
      return selectedPlant.thresholds;
    }
    const t = customThresholds;
    const parsed = {
      phMin:         parseFloat(t.phMin),
      phMax:         parseFloat(t.phMax),
      tdsMin:        parseFloat(t.tdsMin),
      tdsMax:        parseFloat(t.tdsMax),
      tempMin:       parseFloat(t.tempMin),
      tempMax:       parseFloat(t.tempMax),
      waterLevelMin: parseFloat(t.waterLevelMin),
    };
    // Validate
    for (const [key, val] of Object.entries(parsed)) {
      if (isNaN(val)) {
        Alert.alert('Invalid Threshold', `Please enter a valid number for "${key}".`);
        return null;
      }
    }
    return parsed;
  };

  const handlePlantPod = () => {
    if (name.trim() === '' || location.trim() === '') {
      Alert.alert('Missing Info', 'Please enter a plant name and location.');
      return;
    }

    const thresholds = resolveThresholds();
    if (!thresholds) return; // validation failed inside resolveThresholds

    const user = auth.currentUser;
    if (!user) return;

    const podsListRef = ref(database, `users/${user.uid}/pods`);
    const newPodRef = push(podsListRef);

    set(newPodRef, {
      name:             name,
      location:         location,
      healthPercentage: 100,
      stage:            'Planted',
      plantedAt:        Date.now(),
      imageUrl:         selectedPlant.url,
      thresholds,         // ← persisted to Firebase for notification monitoring
    })
    .then(() => {
      navigation.goBack();
    })
    .catch((error) => {
      Alert.alert('Error', error.message);
    });
  };

  const isCustom = selectedPlant.id === 'custom';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add New Pod</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView style={styles.content} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView showsVerticalScrollIndicator={false}>

          {/* ── Step 1: Plant selector ── */}
          <Text style={styles.label}>1. Select Plant Type</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectorScroll}>
            {PLANT_OPTIONS.map((plant) => (
              <TouchableOpacity
                key={plant.id}
                style={[
                  styles.imageOption,
                  selectedPlant.id === plant.id && styles.imageOptionSelected,
                ]}
                onPress={() => handleSelectPlant(plant)}
              >
                {plant.url ? (
                  <Image source={{ uri: plant.url }} style={styles.optionImage} />
                ) : (
                  /* Custom Plant — icon tile */
                  <View style={styles.customIconTile}>
                    <Ionicons name="construct-outline" size={32} color="#84CC16" />
                    <Text style={styles.customIconLabel}>Custom</Text>
                  </View>
                )}
                {selectedPlant.id === plant.id && (
                  <View style={styles.checkBadge}>
                    <Ionicons name="checkmark" size={16} color="#FFF" />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* ── Step 2: Name ── */}
          <Text style={styles.label}>2. Customize Name (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Sweet Basil, Cherry Tomato"
            placeholderTextColor="#8E8E93"
            value={name}
            onChangeText={setName}
          />

          {/* ── Step 3: Location ── */}
          <Text style={styles.label}>3. Where is this pod located?</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Kitchen Counter, Window Sill"
            placeholderTextColor="#8E8E93"
            value={location}
            onChangeText={setLocation}
          />

          {/* ── Step 4: Custom Thresholds (only shown for Custom Plant) ── */}
          {isCustom && (
            <>
              <Text style={styles.label}>4. Set Sensor Thresholds</Text>
              <View style={styles.thresholdCard}>
                <Text style={styles.thresholdHint}>
                  Notifications will fire when any reading falls outside these ranges.
                </Text>

                <Text style={styles.thresholdGroupLabel}>pH</Text>
                <View style={styles.thresholdRow}>
                  <View style={styles.thresholdField}>
                    <Text style={styles.thresholdSubLabel}>Min</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="decimal-pad"
                      value={customThresholds.phMin}
                      onChangeText={(v) => updateCustom('phMin', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="5.5"
                    />
                  </View>
                  <View style={styles.thresholdSeparator} />
                  <View style={styles.thresholdField}>
                    <Text style={styles.thresholdSubLabel}>Max</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="decimal-pad"
                      value={customThresholds.phMax}
                      onChangeText={(v) => updateCustom('phMax', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="7.0"
                    />
                  </View>
                </View>

                <Text style={styles.thresholdGroupLabel}>TDS (ppm)</Text>
                <View style={styles.thresholdRow}>
                  <View style={styles.thresholdField}>
                    <Text style={styles.thresholdSubLabel}>Min</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="number-pad"
                      value={customThresholds.tdsMin}
                      onChangeText={(v) => updateCustom('tdsMin', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="700"
                    />
                  </View>
                  <View style={styles.thresholdSeparator} />
                  <View style={styles.thresholdField}>
                    <Text style={styles.thresholdSubLabel}>Max</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="number-pad"
                      value={customThresholds.tdsMax}
                      onChangeText={(v) => updateCustom('tdsMax', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="1500"
                    />
                  </View>
                </View>

                <Text style={styles.thresholdGroupLabel}>Temperature (°C)</Text>
                <View style={styles.thresholdRow}>
                  <View style={styles.thresholdField}>
                    <Text style={styles.thresholdSubLabel}>Min</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="decimal-pad"
                      value={customThresholds.tempMin}
                      onChangeText={(v) => updateCustom('tempMin', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="15"
                    />
                  </View>
                  <View style={styles.thresholdSeparator} />
                  <View style={styles.thresholdField}>
                    <Text style={styles.thresholdSubLabel}>Max</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="decimal-pad"
                      value={customThresholds.tempMax}
                      onChangeText={(v) => updateCustom('tempMax', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="27"
                    />
                  </View>
                </View>

                <Text style={styles.thresholdGroupLabel}>Min Water Level (%)</Text>
                <View style={styles.thresholdRow}>
                  <View style={[styles.thresholdField, { flex: 1 }]}>
                    <Text style={styles.thresholdSubLabel}>Minimum %</Text>
                    <TextInput
                      style={styles.thresholdInput}
                      keyboardType="number-pad"
                      value={customThresholds.waterLevelMin}
                      onChangeText={(v) => updateCustom('waterLevelMin', v)}
                      placeholderTextColor="#8E8E93"
                      placeholder="20"
                    />
                  </View>
                </View>
              </View>
            </>
          )}

          <TouchableOpacity style={styles.primaryButton} onPress={handlePlantPod}>
            <Text style={styles.primaryButtonText}>Plant Pod</Text>
          </TouchableOpacity>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15 },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#1C1C1E' },
  content: { flex: 1, padding: 20 },
  label: { fontSize: 16, fontWeight: '800', color: '#1C1C1E', marginBottom: 15, marginTop: 10 },

  // Image selector
  selectorScroll: { marginBottom: 30 },
  imageOption: { width: 100, height: 100, borderRadius: 16, marginRight: 15, borderWidth: 3, borderColor: 'transparent', position: 'relative' },
  imageOptionSelected: { borderColor: '#84CC16' },
  optionImage: { width: '100%', height: '100%', borderRadius: 12 },
  checkBadge: { position: 'absolute', top: -5, right: -5, backgroundColor: '#84CC16', width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' },

  // Custom Plant icon tile
  customIconTile: { width: '100%', height: '100%', borderRadius: 12, backgroundColor: '#F2F2F7', justifyContent: 'center', alignItems: 'center' },
  customIconLabel: { fontSize: 10, fontWeight: '700', color: '#84CC16', marginTop: 4 },

  // Inputs
  input: { backgroundColor: '#F2F2F7', width: '100%', padding: 16, borderRadius: 16, fontSize: 16, marginBottom: 25, color: '#1C1C1E' },
  primaryButton: { backgroundColor: '#1C1C1E', width: '100%', paddingVertical: 18, borderRadius: 30, alignItems: 'center', marginTop: 10, marginBottom: 40 },
  primaryButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },

  // Custom threshold card
  thresholdCard: { backgroundColor: '#F2F2F7', borderRadius: 20, padding: 18, marginBottom: 25 },
  thresholdHint: { fontSize: 13, color: '#6B7280', marginBottom: 18, lineHeight: 19 },
  thresholdGroupLabel: { fontSize: 14, fontWeight: '700', color: '#1C1C1E', marginBottom: 10, marginTop: 6 },
  thresholdRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  thresholdField: { flex: 1 },
  thresholdSeparator: { width: 16 },
  thresholdSubLabel: { fontSize: 11, fontWeight: '600', color: '#8E8E93', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  thresholdInput: { backgroundColor: '#FFFFFF', padding: 14, borderRadius: 12, fontSize: 16, color: '#1C1C1E', borderWidth: 1, borderColor: '#E5E7EB' },
});