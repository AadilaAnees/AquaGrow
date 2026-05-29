import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Image, 
  TouchableOpacity, 
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Import Firebase tools
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { ref, set } from 'firebase/database';
import { auth, database } from '../firebaseConfig'; // Your config file

export default function WelcomeScreen({ navigation }) {
  // State to hold what the user types in
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // 1. Function to CREATE a new account
  const handleCreateAccount = () => {
    if (email === '' || password === '') {
      Alert.alert('Error', 'Please enter an email and password.');
      return;
    }

    createUserWithEmailAndPassword(auth, email, password)
      .then((userCredential) => {
        const user = userCredential.user;
        
        // Success! Now let's create their profile in the Realtime Database
        set(ref(database, 'users/' + user.uid), {
          email: user.email,
          xp: 100, // Give them 100 XP to start!
          level: 'Novice Planter',
          streak: 0,
          joinedDate: new Date().toISOString()
        });

        Alert.alert('Success!', 'Account created.');
        navigation.replace('MainTabs'); 
      })
      .catch((error) => {
        Alert.alert('Signup Error', error.message);
      });
  };

  // 2. Function to LOG IN to an existing account
  const handleLogin = () => {
    if (email === '' || password === '') {
      Alert.alert('Error', 'Please enter an email and password.');
      return;
    }

    signInWithEmailAndPassword(auth, email, password)
      .then((userCredential) => {
        // Success! Send them to the dashboard
        navigation.replace('MainTabs'); 
      })
      .catch((error) => {
        Alert.alert('Login Error', error.message);
      });
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Top Image Section */}
      <View style={styles.imageContainer}>
        <Image 
          source={{ uri: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?q=80&w=1000&auto=format&fit=crop' }} 
          style={styles.heroImage} 
        />
      </View>

      {/* Bottom Content Sheet */}
      <View style={styles.bottomSheet}>
        <Text style={styles.title}>Grow Fresh Food</Text>

        {/* Text Inputs */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Email Address"
            placeholderTextColor="#8E8E93"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#8E8E93"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={true} // Hides the password dots
          />
        </View>

        {/* Main CTA Button */}
        <TouchableOpacity style={styles.primaryButton} onPress={handleCreateAccount}>
          <Text style={styles.primaryButtonText}>Create Account</Text>
        </TouchableOpacity>

        {/* Login Link */}
        <View style={styles.loginRow}>
          <Text style={styles.loginText}>Already have an account? </Text>
          <TouchableOpacity onPress={handleLogin}>
            <Text style={styles.loginTextBold}>Log In</Text>
          </TouchableOpacity>
        </View>

      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8F5E9', 
  },
  imageContainer: {
    flex: 0.45, 
    width: '100%',
  },
  heroImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  bottomSheet: {
    flex: 0.55, 
    backgroundColor: '#FFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -30, 
    paddingHorizontal: 30,
    paddingTop: 40,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#1C1C1E',
    textAlign: 'center',
    marginBottom: 20,
  },
  inputContainer: {
    width: '100%',
    marginBottom: 20,
  },
  input: {
    backgroundColor: '#F2F2F7',
    width: '100%',
    padding: 16,
    borderRadius: 16,
    fontSize: 16,
    marginBottom: 15,
    color: '#1C1C1E',
  },
  primaryButton: {
    backgroundColor: '#1C1C1E',
    width: '100%',
    paddingVertical: 18,
    borderRadius: 30,
    alignItems: 'center',
    marginBottom: 20,
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  loginRow: {
    flexDirection: 'row',
    marginBottom: 30,
  },
  loginText: {
    color: '#8E8E93',
    fontSize: 14,
  },
  loginTextBold: {
    color: '#1C1C1E',
    fontSize: 14,
    fontWeight: 'bold',
  },
});