
import React, { useEffect, useState } from 'react';
import {
  View,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

import { supabase } from './supabase';

export default function SecurityScreen() {
  const [userId, setUserId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [hasPin, setHasPin] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricName, setBiometricName] = useState('Fingerprint');

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const pinKey = userId
    ? `worldlink_pin_${userId}`
    : null;

  const biometricKey = userId
    ? `worldlink_biometric_${userId}`
    : null;

  useEffect(() => {
    initializeSecurity();
  }, []);

  async function initializeSecurity() {
    try {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data?.user) {
        Alert.alert(
          'Login required',
          'Please sign in before changing security settings.'
        );
        setLoading(false);
        return;
      }

      const id = data.user.id;
      setUserId(id);

      const storedPin = await SecureStore.getItemAsync(
        `worldlink_pin_${id}`
      );

      const storedBiometric = await SecureStore.getItemAsync(
        `worldlink_biometric_${id}`
      );

      setHasPin(!!storedPin);
      setBiometricEnabled(storedBiometric === 'true');

      const hardware =
        await LocalAuthentication.hasHardwareAsync();

      const enrolled =
        await LocalAuthentication.isEnrolledAsync();

      const types =
        await LocalAuthentication.supportedAuthenticationTypesAsync();

      setBiometricAvailable(hardware && enrolled);

      if (
        types.includes(
          LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION
        )
      ) {
        setBiometricName('Biometric unlock');
      } else {
        setBiometricName('Fingerprint');
      }
    } catch (error) {
      Alert.alert('Security error', error.message);
    } finally {
      setLoading(false);
    }
  }

  async function hashPin(pin, salt) {
    return Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${salt}:${pin}`
    );
  }

  async function verifyPin(pin) {
    const stored = await SecureStore.getItemAsync(pinKey);

    if (!stored) return false;

    try {
      const parsed = JSON.parse(stored);
      const calculated = await hashPin(pin, parsed.salt);

      return calculated === parsed.hash;
    } catch {
      return false;
    }
  }

  function validatePin(pin) {
    return /^[0-9]{6}$/.test(pin);
  }

  async function savePin() {
    if (!validatePin(newPin)) {
      Alert.alert(
        'Invalid PIN',
        'Your PIN must contain exactly six digits.'
      );
      return;
    }

    if (newPin !== confirmPin) {
      Alert.alert('PIN mismatch', 'The two PINs do not match.');
      return;
    }

    setSaving(true);

    try {
      if (hasPin) {
        if (!validatePin(currentPin)) {
          Alert.alert(
            'Current PIN required',
            'Enter your existing six-digit PIN.'
          );
          return;
        }

        const valid = await verifyPin(currentPin);

        if (!valid) {
          Alert.alert('Incorrect PIN', 'Your current PIN is incorrect.');
          return;
        }
      }

      const randomBytes = await Crypto.getRandomBytesAsync(16);

      const salt = Array.from(randomBytes)
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');

      const hash = await hashPin(newPin, salt);

      await SecureStore.setItemAsync(
        pinKey,
        JSON.stringify({ salt, hash })
      );

      setHasPin(true);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');

      Alert.alert('Success', 'Your WorldLink PIN has been saved.');
    } catch (error) {
      Alert.alert('Could not save PIN', error.message);
    } finally {
      setSaving(false);
    }
  }

  async function disablePin() {
    if (!hasPin) {
      Alert.alert('No PIN', 'You have not created a PIN yet.');
      return;
    }

    if (!validatePin(currentPin)) {
      Alert.alert('Enter PIN', 'Enter your current six-digit PIN.');
      return;
    }

    setSaving(true);

    try {
      const valid = await verifyPin(currentPin);

      if (!valid) {
        Alert.alert('Incorrect PIN', 'Your current PIN is incorrect.');
        return;
      }

      await SecureStore.deleteItemAsync(pinKey);
      await SecureStore.deleteItemAsync(biometricKey);

      setHasPin(false);
      setBiometricEnabled(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');

      Alert.alert('PIN disabled', 'Your app PIN has been removed.');
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setSaving(false);
    }
  }

  async function enableBiometric() {
    if (!biometricAvailable) {
      Alert.alert(
        'Not available',
        'This phone has no enrolled biometric authentication.'
      );
      return;
    }

    if (!hasPin) {
      Alert.alert(
        'Create a PIN first',
        'Set your six-digit WorldLink PIN before enabling biometric unlock.'
      );
      return;
    }

    try {
      const result =
        await LocalAuthentication.authenticateAsync({
          promptMessage: 'Verify your identity for WorldLink',
          cancelLabel: 'Cancel',
          disableDeviceFallback: false,
        });

      if (!result.success) return;

      await SecureStore.setItemAsync(biometricKey, 'true');
      setBiometricEnabled(true);

      Alert.alert(
        'Enabled',
        'Biometric unlock is enabled on this device.'
      );
    } catch (error) {
      Alert.alert('Biometric error', error.message);
    }
  }

  async function disableBiometric() {
    try {
      await SecureStore.deleteItemAsync(biometricKey);
      setBiometricEnabled(false);
      Alert.alert('Disabled', 'Biometric unlock has been disabled.');
    } catch (error) {
      Alert.alert('Error', error.message);
    }
  }

  async function testBiometric() {
    if (!biometricAvailable) {
      Alert.alert('Unavailable', 'Biometrics are not available.');
      return;
    }

    const result =
      await LocalAuthentication.authenticateAsync({
        promptMessage: 'Test WorldLink biometric security',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

    if (result.success) {
      Alert.alert('Verified', 'Your device authentication worked.');
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#6957FF" />
        <Text style={styles.loadingText}>Loading security...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Ionicons name="shield-checkmark" size={35} color="#FFFFFF" />
          </View>

          <Text style={styles.title}>WorldLink Security</Text>
          <Text style={styles.subtitle}>
            Protect your account and this device.
          </Text>
        </View>

        <View style={styles.statusCard}>
          <Ionicons name="lock-closed" size={25} color="#16A36A" />
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>Security overview</Text>
            <Text style={styles.statusText}>
              PIN: {hasPin ? 'Enabled' : 'Not set'}
            </Text>
            <Text style={styles.statusText}>
              Biometrics: {biometricEnabled ? 'Enabled' : 'Disabled'}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>App PIN</Text>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Ionicons name="keypad" size={25} color="#6957FF" />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Six-digit secret code</Text>
              <Text style={styles.cardDescription}>
                Create or change your private WorldLink PIN.
              </Text>
            </View>
          </View>

          {hasPin && (
            <TextInput
              style={styles.input}
              value={currentPin}
              onChangeText={setCurrentPin}
              placeholder="Current six-digit PIN"
              placeholderTextColor="#8992A5"
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry={!showCurrent}
            />
          )}

          {hasPin && (
            <TouchableOpacity
              style={styles.eyeButton}
              onPress={() => setShowCurrent(!showCurrent)}
            >
              <Text style={styles.eyeText}>
                {showCurrent ? 'Hide current PIN' : 'Show current PIN'}
              </Text>
            </TouchableOpacity>
          )}

          <TextInput
            style={styles.input}
            value={newPin}
            onChangeText={setNewPin}
            placeholder="New six-digit PIN"
            placeholderTextColor="#8992A5"
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry={!showNew}
          />

          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowNew(!showNew)}
          >
            <Text style={styles.eyeText}>
              {showNew ? 'Hide new PIN' : 'Show new PIN'}
            </Text>
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            value={confirmPin}
            onChangeText={setConfirmPin}
            placeholder="Confirm new PIN"
            placeholderTextColor="#8992A5"
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry={!showConfirm}
          />

          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowConfirm(!showConfirm)}
          >
            <Text style={styles.eyeText}>
              {showConfirm ? 'Hide confirmation' : 'Show confirmation'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={savePin}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>
                {hasPin ? 'Update PIN' : 'Create PIN'}
              </Text>
            )}
          </TouchableOpacity>

          {hasPin && (
            <TouchableOpacity
              style={styles.removeButton}
              onPress={disablePin}
              disabled={saving}
            >
              <Text style={styles.removeText}>Disable PIN</Text>
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.sectionTitle}>Biometric security</Text>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Ionicons name="finger-print" size={32} color="#6957FF" />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{biometricName}</Text>
              <Text style={styles.cardDescription}>
                Use your phone's enrolled biometric authentication.
              </Text>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={value =>
                value ? enableBiometric() : disableBiometric()
              }
              disabled={!biometricAvailable || !hasPin}
              trackColor={{ false: '#C8CEDA', true: '#6957FF' }}
            />
          </View>

          {!biometricAvailable && (
            <Text style={styles.warningText}>
              No enrolled biometric method was detected on this device.
            </Text>
          )}

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={testBiometric}
          >
            <Text style={styles.secondaryButtonText}>
              Test device authentication
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.notice}>
          <Ionicons name="information-circle" size={22} color="#6957FF" />
          <Text style={styles.noticeText}>
            Your PIN is protected using secure device storage. Biometric
            authentication is handled by your phone. These settings do not
            replace your Supabase account password or automatically lock
            the app when it is reopened. We will connect the app-lock
            behavior separately.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F5FB',
  },
  content: {
    padding: 20,
    paddingBottom: 45,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F4F5FB',
  },
  loadingText: {
    marginTop: 12,
    color: '#606A80',
  },
  header: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  headerIcon: {
    backgroundColor: '#6957FF',
    width: 76,
    height: 76,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 27,
    fontWeight: '900',
    color: '#171B2E',
  },
  subtitle: {
    fontSize: 14,
    color: '#707A90',
    marginTop: 7,
  },
  statusCard: {
    backgroundColor: '#E7F8EF',
    padding: 17,
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 25,
  },
  statusTitle: {
    color: '#176D49',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  statusText: {
    color: '#347A5B',
    fontSize: 13,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#20253A',
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    marginBottom: 25,
    elevation: 2,
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 18,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#22283D',
  },
  cardDescription: {
    color: '#788197',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
  input: {
    height: 53,
    borderWidth: 1,
    borderColor: '#E1E4EF',
    borderRadius: 13,
    paddingHorizontal: 15,
    marginTop: 12,
    color: '#20253A',
    backgroundColor: '#FAFBFF',
    fontSize: 16,
    letterSpacing: 3,
  },
  eyeButton: {
    alignSelf: 'flex-end',
    padding: 7,
  },
  eyeText: {
    color: '#6957FF',
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: '#6957FF',
    borderRadius: 13,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 17,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
  },
  removeButton: {
    alignItems: 'center',
    padding: 14,
    marginTop: 5,
  },
  removeText: {
    color: '#D34555',
    fontWeight: '800',
  },
  secondaryButton: {
    backgroundColor: '#F0EEFF',
    borderRadius: 12,
    padding: 15,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#6957FF',
    fontWeight: '800',
  },
  warningText: {
    color: '#A66B16',
    fontSize: 12,
    marginBottom: 14,
    lineHeight: 18,
  },
  notice: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#EBE9FF',
    borderRadius: 15,
    padding: 15,
  },
  noticeText: {
    flex: 1,
    color: '#55517C',
    fontSize: 12,
    lineHeight: 19,
  },
});
