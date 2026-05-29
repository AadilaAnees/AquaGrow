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

// 1. DYNAMIC IMAGE OPTIONS
const PLANT_OPTIONS = [
  { id: 'basil', name: 'Sweet Basil', url: 'https://images.unsplash.com/photo-1615485925600-97237c4fc1ec?w=800' },
  { id: 'mint', name: 'Peppermint', url: 'https://images.unsplash.com/photo-1596781298896-bc9b7b9195d5?w=800' },
  { id: 'tomato', name: 'Cherry Tomato', url: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=800' },
  { id: 'lettuce', name: 'Butterhead Lettuce', url: 'https://images.unsplash.com/photo-1622206151226-18ca2c9ab4a1?w=800' },
  { id: 'spinach', name: 'Baby Spinach', url: 'https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=800' }
];

export default function AddPodScreen({ navigation }) {
  // Default to the first plant in the list
  const [selectedPlant, setSelectedPlant] = useState(PLANT_OPTIONS[0]);
  const [name, setName] = useState(PLANT_OPTIONS[0].name);
  const [location, setLocation] = useState('');

  // When a user taps an image, update the selection AND auto-fill the name
  const handleSelectPlant = (plant) => {
    setSelectedPlant(plant);
    setName(plant.name);
  };

  const handlePlantPod = () => {
    if (name.trim() === '' || location.trim() === '') {
      Alert.alert('Missing Info', 'Please enter a plant name and location.');
      return;
    }

    const user = auth.currentUser;
    if (!user) return;

    const podsListRef = ref(database, `users/${user.uid}/pods`);
    const newPodRef = push(podsListRef); 

    set(newPodRef, {
      name: name,
      location: location,
      healthPercentage: 100, 
      stage: 'Planted',      
      plantedAt: Date.now(), 
      imageUrl: selectedPlant.url // <-- Saves the specific image they tapped!
    })
    .then(() => {
      navigation.goBack();
    })
    .catch((error) => {
      Alert.alert('Error', error.message);
    });
  };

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
          
          <Text style={styles.label}>1. Select Plant Type</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selectorScroll}>
            {PLANT_OPTIONS.map((plant) => (
              <TouchableOpacity 
                key={plant.id} 
                style={[
                  styles.imageOption, 
                  selectedPlant.id === plant.id && styles.imageOptionSelected
                ]}
                onPress={() => handleSelectPlant(plant)}
              >
                <Image source={{ uri: plant.url }} style={styles.optionImage} />
                {selectedPlant.id === plant.id && (
                  <View style={styles.checkBadge}>
                    <Ionicons name="checkmark" size={16} color="#FFF" />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>2. Customize Name (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Sweet Basil, Cherry Tomato"
            placeholderTextColor="#8E8E93"
            value={name}
            onChangeText={setName}
          />

          <Text style={styles.label}>3. Where is this pod located?</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g., Kitchen Counter, Window Sill"
            placeholderTextColor="#8E8E93"
            value={location}
            onChangeText={setLocation}
          />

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
  
  // New Styles for the Image Selector
  selectorScroll: { marginBottom: 30 },
  imageOption: { width: 100, height: 100, borderRadius: 16, marginRight: 15, borderWidth: 3, borderColor: 'transparent', position: 'relative' },
  imageOptionSelected: { borderColor: '#84CC16' }, // Green border when tapped
  optionImage: { width: '100%', height: '100%', borderRadius: 12 },
  checkBadge: { position: 'absolute', top: -5, right: -5, backgroundColor: '#84CC16', width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' },

  input: { backgroundColor: '#F2F2F7', width: '100%', padding: 16, borderRadius: 16, fontSize: 16, marginBottom: 25, color: '#1C1C1E' },
  primaryButton: { backgroundColor: '#1C1C1E', width: '100%', paddingVertical: 18, borderRadius: 30, alignItems: 'center', marginTop: 10, marginBottom: 40 },
  primaryButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
});