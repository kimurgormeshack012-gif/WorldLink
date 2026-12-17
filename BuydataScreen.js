
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  StatusBar,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const PACKAGES = [
  { id: '1', name: 'Daily 500MB', data: '500 MB', price: 25 },
  { id: '2', name: 'Daily 1GB', data: '1 GB', price: 50 },
  { id: '3', name: 'Weekly 2GB', data: '2 GB', price: 100 },
  { id: '4', name: 'Weekly 5GB', data: '5 GB', price: 250 },
  { id: '5', name: 'Monthly 10GB', data: '10 GB', price: 500 },
  { id: '6', name: 'Monthly 20GB', data: '20 GB', price: 1000 },
];

export default function BuyDataScreen({ navigation }) {
  const [selected, setSelected] = useState(null);
  const [phone, setPhone] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    getUser();
  }, []);

  const getUser = async () => {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      setHistoryLoading(false);
      return;
    }

    setUser(data.user);
    loadHistory(data.user.id);
  };

  const loadHistory = async (userId) => {
    try {
      const { data, error } = await supabase
        .from('data_purchases')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setHistory(data || []);
    } catch (error) {
      console.log('History error:', error.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const purchaseData = async () => {
    if (!user) {
      Alert.alert('Login required', 'Please sign in first.');
      return;
    }

    if (!selected) {
      Alert.alert('Select bundle', 'Choose a data package first.');
      return;
    }

    const cleanPhone = phone.replace(/\s/g, '');

    if (!/^(\+254|254|0)7\d{8}$/.test(cleanPhone)) {
      Alert.alert(
        'Invalid phone number',
        'Enter a valid Kenyan Safaricom number.'
      );
      return;
    }

    Alert.alert(
      'Confirm purchase',
      `Package: ${selected.name}\nAmount: KSh ${selected.price}\nPhone: ${cleanPhone}\n\nContinue?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          onPress: () => startPayment(cleanPhone),
        },
      ]
    );
  };

  const startPayment = async (cleanPhone) => {
    setLoading(true);

    try {
      // This calls your secure server-side payment function.
      // The function must initiate the actual M-Pesa STK Push.
      const { data, error } = await supabase.functions.invoke(
        'buy-data',
        {
          body: {
            phone: cleanPhone,
            package_id: selected.id,
          },
        }
      );

      if (error) throw error;

      if (!data || data.success !== true) {
        throw new Error(
          data?.message || 'Payment request could not be completed.'
        );
      }

      Alert.alert(
        'Payment requested',
        data.message || 'Check your phone for the M-Pesa payment prompt.'
      );

      setSelected(null);
      await loadHistory(user.id);

    } catch (error) {
      Alert.alert('Purchase failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation?.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Buy Data</Text>

        <Ionicons name="wifi" size={25} color="#0095f6" />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.banner}>
          <Ionicons name="globe-outline" size={38} color="#0095f6" />

          <Text style={styles.bannerTitle}>
            Stay connected with Worldlink
          </Text>

          <Text style={styles.bannerText}>
            Choose your internet bundle and purchase using M-Pesa.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Choose a data bundle</Text>

        <View style={styles.packageGrid}>
          {PACKAGES.map(item => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.package,
                selected?.id === item.id && styles.selectedPackage,
              ]}
              onPress={() => setSelected(item)}
            >
              <Ionicons
                name="wifi"
                size={25}
                color={selected?.id === item.id ? '#0095f6' : '#aaa'}
              />

              <Text style={styles.packageData}>{item.data}</Text>
              <Text style={styles.packageName}>{item.name}</Text>

              <Text style={styles.packagePrice}>
                KSh {item.price}
              </Text>

              {selected?.id === item.id && (
                <Ionicons
                  name="checkmark-circle"
                  size={19}
                  color="#0095f6"
                />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.paymentBox}>
          <Text style={styles.sectionTitle}>Payment details</Text>

          <Text style={styles.inputLabel}>
            Safaricom M-Pesa phone number
          </Text>

          <TextInput
            style={styles.input}
            placeholder="07XXXXXXXX"
            placeholderTextColor="#777"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
            maxLength={13}
          />

          {selected && (
            <View style={styles.summary}>
              <Text style={styles.summaryText}>
                {selected.name}
              </Text>

              <Text style={styles.summaryPrice}>
                KSh {selected.price}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.buyButton,
              (!selected || loading) && styles.disabledButton,
            ]}
            onPress={purchaseData}
            disabled={!selected || loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons
                  name="phone-portrait-outline"
                  size={21}
                  color="#fff"
                />

                <Text style={styles.buyButtonText}>
                  Buy with M-Pesa
                </Text>
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.notice}>
            Payments are processed through a secure server-side
            M-Pesa integration.
          </Text>
        </View>

        <View style={styles.historyBox}>
          <Text style={styles.sectionTitle}>
            Purchase history
          </Text>

          {historyLoading ? (
            <ActivityIndicator color="#0095f6" />
          ) : history.length === 0 ? (
            <Text style={styles.empty}>
              No purchases yet.
            </Text>
          ) : (
            history.map(item => (
              <View key={item.id} style={styles.historyItem}>
                <Ionicons
                  name="receipt-outline"
                  size={23}
                  color="#0095f6"
                />

                <View style={{ flex: 1 }}>
                  <Text style={styles.historyName}>
                    {item.package_name || 'Data bundle'}
                  </Text>

                  <Text style={styles.historyStatus}>
                    {item.status || 'Pending'}
                  </Text>
                </View>

                <Text style={styles.historyPrice}>
                  KSh {item.amount}
                </Text>
              </View>
            ))
          )}
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080808',
  },
  header: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 0.5,
    borderBottomColor: '#333',
  },
  backButton: {
    padding: 5,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  banner: {
    margin: 16,
    padding: 22,
    backgroundColor: '#151e2a',
    borderRadius: 15,
    alignItems: 'center',
  },
  bannerTitle: {
    color: '#fff',
    fontSize: 19,
    fontWeight: 'bold',
    marginTop: 12,
  },
  bannerText: {
    color: '#aaa',
    textAlign: 'center',
    marginTop: 8,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    margin: 16,
  },
  packageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
  },
  package: {
    width: '46%',
    margin: '2%',
    backgroundColor: '#181818',
    borderRadius: 12,
    padding: 15,
    borderWidth: 1,
    borderColor: '#292929',
    alignItems: 'center',
    gap: 7,
  },
  selectedPackage: {
    borderColor: '#0095f6',
    backgroundColor: '#101e2c',
  },
  packageData: {
    color: '#fff',
    fontSize: 23,
    fontWeight: 'bold',
  },
  packageName: {
    color: '#aaa',
    fontSize: 12,
  },
  packagePrice: {
    color: '#0095f6',
    fontSize: 17,
    fontWeight: 'bold',
  },
  paymentBox: {
    margin: 14,
    padding: 12,
    backgroundColor: '#151515',
    borderRadius: 13,
  },
  inputLabel: {
    color: '#bbb',
    marginHorizontal: 5,
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#252525',
    color: '#fff',
    padding: 14,
    borderRadius: 9,
    marginHorizontal: 5,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 15,
  },
  summaryText: {
    color: '#fff',
  },
  summaryPrice: {
    color: '#0095f6',
    fontWeight: 'bold',
  },
  buyButton: {
    backgroundColor: '#0095f6',
    padding: 15,
    borderRadius: 10,
    margin: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  disabledButton: {
    opacity: 0.5,
  },
  buyButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  notice: {
    color: '#888',
    fontSize: 11,
    textAlign: 'center',
    margin: 8,
  },
  historyBox: {
    margin: 14,
    marginBottom: 35,
  },
  empty: {
    color: '#888',
    padding: 15,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#292929',
    gap: 12,
  },
  historyName: {
    color: '#fff',
    fontWeight: 'bold',
  },
  historyStatus: {
    color: '#aaa',
    marginTop: 4,
  },
  historyPrice: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
