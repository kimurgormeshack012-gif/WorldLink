
import React, { useState, useEffect, useCallback } from 'react';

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
  {
    id: '2GB_WEEKLY',
    name: 'Weekly 2GB',
    data: '2 GB',
    price: 100,
  },
  {
    id: '5GB_WEEKLY',
    name: 'Weekly 5GB',
    data: '5 GB',
    price: 250,
  },
  {
    id: '10GB_MONTHLY',
    name: 'Monthly 10GB',
    data: '10 GB',
    price: 500,
  },
  {
    id: '20GB_MONTHLY',
    name: 'Monthly 20GB',
    data: '20 GB',
    price: 1000,
  },
];

const FUNCTION_NAME = 'mpesa-data-payments';

const PACKAGE_NAMES = {
  '2GB_WEEKLY': 'Weekly 2GB',
  '5GB_WEEKLY': 'Weekly 5GB',
  '10GB_MONTHLY': 'Monthly 10GB',
  '20GB_MONTHLY': 'Monthly 20GB',
};

function normalizePhone(value) {
  const digits = value.replace(/\D/g, '');

  if (/^0[17]\d{8}$/.test(digits)) {
    return '254' + digits.slice(1);
  }

  if (/^[17]\d{8}$/.test(digits)) {
    return '254' + digits;
  }

  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }

  return null;
}

function formatDate(value) {
  if (!value) return '';

  return new Date(value).toLocaleString();
}

function getStatusColor(status) {
  switch (status) {
    case 'paid':
      return '#24D18F';

    case 'failed':
    case 'cancelled':
      return '#FF5252';

    default:
      return '#FFB74D';
  }
}

export default function BuyDataScreen({ navigation }) {
  const [selected, setSelected] = useState(null);
  const [phone, setPhone] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [user, setUser] = useState(null);

  const loadHistory = useCallback(async (userId) => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from('data_purchases')
        .select(
          'id, package_code, bundle_size_gb, price_kes, status, mpesa_receipt_number, created_at'
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setHistory(data || []);
    } catch (error) {
      console.log('Purchase history error:', error.message);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const getUser = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data?.user) {
        setUser(null);
        setHistoryLoading(false);
        return;
      }

      setUser(data.user);
      await loadHistory(data.user.id);
    } catch (error) {
      console.log('User loading error:', error.message);
      setHistoryLoading(false);
    }
  }, [loadHistory]);

  useEffect(() => {
    getUser();
  }, [getUser]);

  const purchaseData = () => {
    if (!user) {
      Alert.alert(
        'Login required',
        'Please sign in to your WorldLink account.'
      );
      return;
    }

    if (!selected) {
      Alert.alert(
        'Select bundle',
        'Choose a data package first.'
      );
      return;
    }

    const cleanPhone = normalizePhone(phone);

    if (!cleanPhone) {
      Alert.alert(
        'Invalid phone number',
        'Enter a valid Kenyan Safaricom number, such as 0712345678.'
      );
      return;
    }

    Alert.alert(
      'Confirm purchase',
      `Package: ${selected.name}\nAmount: KSh ${selected.price}\nPhone: ${cleanPhone}\n\nContinue to M-Pesa?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Continue',
          onPress: () => startPayment(cleanPhone),
        },
      ]
    );
  };

  const startPayment = async (cleanPhone) => {
    if (loading || !selected) return;

    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        FUNCTION_NAME,
        {
          body: {
            phoneNumber: cleanPhone,
            packageCode: selected.id,
          },
        }
      );

      if (error) {
        let message = error.message || 'Payment service unavailable.';

        try {
          const response = error.context;

          if (response && typeof response.json === 'function') {
            const details = await response.json();

            if (details?.error) {
              message = details.error;
            }
          }
        } catch (_) {}

        throw new Error(message);
      }

      if (!data || data.success !== true) {
        throw new Error(
          data?.error ||
          data?.message ||
          'The payment request could not be started.'
        );
      }

      Alert.alert(
        'M-Pesa prompt sent',
        data.message ||
          'Check your phone for the M-Pesa payment prompt. Only approve a payment you intended to make.'
      );

      setSelected(null);

      await loadHistory(user.id);

    } catch (error) {
      console.log('WorldLink M-Pesa error:', error);

      Alert.alert(
        'Payment request failed',
        error.message || 'Please try again later.'
      );
    } finally {
      setLoading(false);
    }
  };

  const renderHistory = () => {
    if (historyLoading) {
      return (
        <ActivityIndicator
          color="#0095f6"
          style={{ margin: 20 }}
        />
      );
    }

    if (history.length === 0) {
      return (
        <Text style={styles.empty}>
          No purchases yet.
        </Text>
      );
    }

    return history.map(item => {
      const status = item.status || 'pending';

      return (
        <View key={item.id} style={styles.historyItem}>
          <Ionicons
            name="receipt-outline"
            size={23}
            color="#0095f6"
          />

          <View style={{ flex: 1 }}>
            <Text style={styles.historyName}>
              {PACKAGE_NAMES[item.package_code] || 'Data bundle'}
            </Text>

            <Text
              style={[
                styles.historyStatus,
                { color: getStatusColor(status) },
              ]}
            >
              {status.toUpperCase()}
            </Text>

            {!!item.mpesa_receipt_number && (
              <Text style={styles.receipt}>
                Receipt: {item.mpesa_receipt_number}
              </Text>
            )}

            <Text style={styles.historyDate}>
              {formatDate(item.created_at)}
            </Text>
          </View>

          <Text style={styles.historyPrice}>
            KSh {item.price_kes}
          </Text>
        </View>
      );
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation?.goBack()}
          style={styles.backButton}
        >
          <Ionicons
            name="arrow-back"
            size={24}
            color="#fff"
          />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          Buy Data
        </Text>

        <Ionicons
          name="wifi"
          size={25}
          color="#0095f6"
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.banner}>
          <Ionicons
            name="globe-outline"
            size={38}
            color="#0095f6"
          />

          <Text style={styles.bannerTitle}>
            Stay connected with WorldLink
          </Text>

          <Text style={styles.bannerText}>
            Choose your internet bundle and purchase using M-Pesa.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>
          Choose a data bundle
        </Text>

        <View style={styles.packageGrid}>
          {PACKAGES.map(item => (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.package,
                selected?.id === item.id &&
                  styles.selectedPackage,
              ]}
              onPress={() => setSelected(item)}
              disabled={loading}
            >
              <Ionicons
                name="wifi"
                size={25}
                color={
                  selected?.id === item.id
                    ? '#0095f6'
                    : '#aaa'
                }
              />

              <Text style={styles.packageData}>
                {item.data}
              </Text>

              <Text style={styles.packageName}>
                {item.name}
              </Text>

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
          <Text style={styles.sectionTitle}>
            Payment details
          </Text>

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
            editable={!loading}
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
            Payment requests are sent through WorldLink's secure
            server-side M-Pesa integration. Confirm the amount
            on your phone before approving.
          </Text>
        </View>

        <View style={styles.historyBox}>
          <View style={styles.historyHeader}>
            <Text style={styles.sectionTitle}>
              Purchase history
            </Text>

            <TouchableOpacity
              onPress={() => user && loadHistory(user.id)}
              disabled={historyLoading}
            >
              <Ionicons
                name="refresh"
                size={21}
                color="#0095f6"
              />
            </TouchableOpacity>
          </View>

          {renderHistory()}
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

  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    marginTop: 4,
    fontWeight: 'bold',
    fontSize: 11,
  },

  receipt: {
    color: '#24D18F',
    fontSize: 11,
    marginTop: 4,
  },

  historyDate: {
    color: '#777',
    fontSize: 10,
    marginTop: 4,
  },

  historyPrice: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
