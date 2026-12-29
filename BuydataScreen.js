
import React, { useState, useEffect, useCallback } from 'react';

import {
  View,
  Text as NativeText,
  TouchableOpacity,
  TextInput as NativeTextInput,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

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
          color="#5363F5"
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
            color="#5363F5"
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
          color="#5363F5"
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.banner}>
          <Ionicons
            name="globe-outline"
            size={38}
            color="#5363F5"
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

        <View style={styles.packageList}>
          {PACKAGES.map(item => (
            <View
              key={item.id}
              style={[
                styles.packageCard,
                selected?.id === item.id && styles.selectedPackage,
              ]}
            >
              <View style={styles.packageInfoRow}>
                <View style={styles.operatorLogo}>
                  <Text style={styles.operatorLogoText}>S</Text>
                </View>

                <View style={styles.packageCopy}>
                  <Text style={styles.packagePrice}>KSh {item.price}</Text>
                  <Text style={styles.packageName}>{item.name}</Text>
                  <Text style={styles.packageData}>{item.data} data bundle</Text>
                </View>

                {selected?.id === item.id && (
                  <Ionicons name="checkmark-circle" size={23} color="#5363F5" />
                )}
              </View>

              <TouchableOpacity
                style={styles.selectButton}
                onPress={() => setSelected(item)}
                disabled={loading}
                activeOpacity={0.85}
              >
                <Text style={styles.selectButtonText}>
                  {selected?.id === item.id ? 'Selected' : 'Select'}
                </Text>
              </TouchableOpacity>
            </View>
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
                color="#5363F5"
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
  container: { flex: 1, backgroundColor: '#090B10' },
  header: {
    height: 58, paddingHorizontal: 18, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#343944',
  },
  backButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#5363F5', fontSize: 19, fontWeight: '900', letterSpacing: 0.2 },
  dataIllustration: { width: 76, height: 76, borderRadius: 22, backgroundColor: '#10263A', borderWidth: 1, borderColor: '#1769D2', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 2, marginBottom: 4 },
  banner: {
    marginHorizontal: 16, marginTop: 16, marginBottom: 10,
    padding: 18, backgroundColor: '#17191F', borderRadius: 16,
    alignItems: 'center', borderWidth: 1, borderColor: '#343944',
  },
  bannerTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginTop: 10 },
  bannerText: { color: '#A5A5A5', textAlign: 'center', marginTop: 6, lineHeight: 19, fontSize: 12 },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '800', marginHorizontal: 16, marginTop: 18, marginBottom: 12 },
  packageList: { paddingHorizontal: 14, paddingTop: 2, paddingBottom: 4 },
  packageCard: {
    width: '100%', minHeight: 166, marginBottom: 13, padding: 14,
    backgroundColor: '#17191F', borderRadius: 19,
    borderWidth: 1, borderColor: '#343944', justifyContent: 'space-between',
  },
  packageInfoRow: { flexDirection: 'row', alignItems: 'center', minHeight: 72, gap: 13 },
  operatorLogo: {
    width: 66, height: 66, borderRadius: 33, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E7E9EF',
  },
  operatorLogoText: { color: '#168B52', fontSize: 30, fontWeight: '900', fontStyle: 'italic' },
  packageCopy: { flex: 1, justifyContent: 'center', gap: 3 },
  selectedPackage: { borderColor: '#5363F5', backgroundColor: '#171B2B' },
  packageData: { color: '#A5A9B4', fontSize: 13, lineHeight: 18 },
  packageName: { color: '#A5A9B4', fontSize: 14, lineHeight: 19 },
  packagePrice: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', lineHeight: 25 },
  selectButton: {
    width: '100%', height: 56, marginTop: 13, borderRadius: 13,
    backgroundColor: '#5363F5', alignItems: 'center', justifyContent: 'center',
  },
  selectButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  paymentBox: {
    marginHorizontal: 14, marginTop: 12, padding: 15,
    backgroundColor: '#171717', borderRadius: 15,
    borderWidth: 1, borderColor: '#292929',
  },
  inputLabel: { color: '#BDBDBD', marginHorizontal: 3, marginBottom: 8, fontSize: 12, fontWeight: '600' },
  input: {
    backgroundColor: '#20232B', color: '#fff', padding: 14,
    borderRadius: 11, marginHorizontal: 2, borderWidth: 1, borderColor: '#343944',
  },
  summary: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 15, paddingHorizontal: 4,
  },
  summaryText: { color: '#fff', fontWeight: '600' },
  summaryPrice: { color: '#5363F5', fontWeight: '800' },
  buyButton: {
    backgroundColor: '#5363F5', padding: 15, borderRadius: 12,
    marginTop: 8, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10,
  },
  disabledButton: { opacity: 0.5 },
  buyButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  notice: { color: '#858585', fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 12, marginHorizontal: 5 },
  historyBox: { marginHorizontal: 14, marginTop: 8, marginBottom: 35 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  empty: { color: '#888', padding: 16, textAlign: 'center' },
  historyItem: {
    flexDirection: 'row', alignItems: 'center', padding: 14,
    backgroundColor: '#171717', borderRadius: 13, marginBottom: 9,
    borderWidth: 1, borderColor: '#292929', gap: 12,
  },
  historyName: { color: '#fff', fontWeight: '700', fontSize: 13 },
  historyStatus: { marginTop: 5, fontWeight: '800', fontSize: 10, letterSpacing: 0.5 },
  receipt: { color: '#24D18F', fontSize: 11, marginTop: 4 },
  historyDate: { color: '#777', fontSize: 10, marginTop: 4 },
  historyPrice: { color: '#fff', fontWeight: '800', fontSize: 13 },
});;
