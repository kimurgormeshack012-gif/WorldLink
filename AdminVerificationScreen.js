import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text as NativeText, TouchableOpacity, ScrollView, StyleSheet,
  ActivityIndicator, RefreshControl, Alert, Linking
} from 'react-native';
import { LocalizedText as Text } from './translations';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const C = {
  bg: '#080D20', card: '#111A33', border: '#263454',
  blue: '#287BFF', text: '#FFFFFF', muted: '#9BA9C7',
  green: '#21C77A', red: '#FF6262',
};

export default function AdminVerificationScreen({ navigation }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [workingId, setWorkingId] = useState(null);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        'verification-admin',
        { body: { action: 'list' } }
      );
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
    } catch (e) {
      setError(e?.message || 'Could not load verification requests.');
      setRequests([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const review = (item, decision) => {
    const actionLabel = decision === 'approved' ? 'approve' : 'reject';
    Alert.alert(
      decision === 'approved' ? 'Approve verification?' : 'Reject verification?',
      'This will ' + actionLabel + ' the request for ' + item.display_name + '.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: decision === 'approved' ? 'Approve' : 'Reject',
          style: decision === 'approved' ? 'default' : 'destructive',
          onPress: async () => {
            setWorkingId(item.id);
            try {
              const { data, error: invokeError } = await supabase.functions.invoke(
                'verification-admin',
                { body: { action: 'review', requestId: item.id, decision } }
              );
              if (invokeError) throw invokeError;
              if (data?.error) throw new Error(data.error);
              Alert.alert('Updated', decision === 'approved'
                ? 'Verification approved and badge issued.'
                : 'Verification request rejected.');
              await loadRequests(true);
            } catch (e) {
              Alert.alert('Review failed', e?.message || 'Please try again.');
            } finally {
              setWorkingId(null);
            }
          },
        },
      ]
    );
  };

  const openEvidence = async (url) => {
    if (!url) return;
    if (!/^https:\/\//i.test(url)) {
      Alert.alert('Invalid link', 'Evidence links must use HTTPS.');
      return;
    }
    try { await Linking.openURL(url); }
    catch { Alert.alert('Could not open link', 'Check the evidence URL and try again.'); }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={24} color={C.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Verification review</Text>
          <Text style={styles.subtitle}>WorldLink administrator tools</Text>
        </View>
        <TouchableOpacity onPress={() => loadRequests()} style={styles.refresh}>
          <Ionicons name="refresh" size={21} color={C.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.summary}>
        <Ionicons name="shield-checkmark" size={23} color={C.blue} />
        <Text style={styles.summaryText}>
          {requests.length} pending {requests.length === 1 ? 'application' : 'applications'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={C.blue} />
          <Text style={styles.muted}>Loading requests...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={42} color={C.red} />
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={() => loadRequests()}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); loadRequests(true); }}
              tintColor={C.blue}
            />
          }
        >
          {requests.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="checkmark-done-circle-outline" size={52} color={C.green} />
              <Text style={styles.emptyTitle}>All caught up</Text>
              <Text style={styles.muted}>There are no pending verification applications.</Text>
            </View>
          ) : requests.map(item => (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={22} color={C.blue} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{item.display_name}</Text>
                  <Text style={styles.handle}>
                    {item.profile_username ? '@' + item.profile_username : 'WorldLink member'}
                  </Text>
                </View>
                <View style={styles.typePill}>
                  <Text style={styles.typeText}>{String(item.request_type || 'creator').replace('_', ' ')}</Text>
                </View>
              </View>

              <Text style={styles.reason}>{item.reason}</Text>
              <Text style={styles.date}>
                Submitted {item.submitted_at ? new Date(item.submitted_at).toLocaleString() : 'recently'}
              </Text>

              {item.evidence_url ? (
                <TouchableOpacity style={styles.evidence} onPress={() => openEvidence(item.evidence_url)}>
                  <Ionicons name="open-outline" size={17} color={C.blue} />
                  <Text style={styles.evidenceText}>Open evidence link</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.noEvidence}>No evidence link provided</Text>
              )}

              <View style={styles.actions}>
                <TouchableOpacity
                  style={[styles.action, styles.reject]}
                  disabled={!!workingId}
                  onPress={() => review(item, 'rejected')}
                >
                  {workingId === item.id ? <ActivityIndicator color={C.text} /> : (
                    <Text style={styles.buttonText}>Reject</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.action, styles.approve]}
                  disabled={!!workingId}
                  onPress={() => review(item, 'approved')}
                >
                  <Text style={styles.buttonText}>Approve</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderColor: C.border },
  back: { padding: 7, marginRight: 8 },
  title: { color: C.text, fontSize: 19, fontWeight: '900' },
  subtitle: { color: C.muted, fontSize: 11, marginTop: 3 },
  refresh: { padding: 9 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, margin: 15, padding: 14, borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  summaryText: { color: C.text, fontSize: 13, fontWeight: '800' },
  list: { paddingHorizontal: 15, paddingBottom: 35 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 25 },
  muted: { color: C.muted, fontSize: 12, marginTop: 9, textAlign: 'center' },
  error: { color: C.red, textAlign: 'center', marginTop: 12, lineHeight: 19 },
  retry: { backgroundColor: C.blue, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10, marginTop: 16 },
  empty: { alignItems: 'center', padding: 35, marginTop: 35 },
  emptyTitle: { color: C.text, fontSize: 18, fontWeight: '900', marginTop: 12 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 15, padding: 14, marginBottom: 13 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 43, height: 43, borderRadius: 22, backgroundColor: '#1B2B4D', alignItems: 'center', justifyContent: 'center' },
  name: { color: C.text, fontSize: 15, fontWeight: '900' },
  handle: { color: C.muted, fontSize: 11, marginTop: 3 },
  typePill: { backgroundColor: '#172B4D', borderRadius: 15, paddingHorizontal: 10, paddingVertical: 6 },
  typeText: { color: '#83B8FF', fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
  reason: { color: C.text, fontSize: 13, lineHeight: 20, marginTop: 14 },
  date: { color: C.muted, fontSize: 10, marginTop: 10 },
  evidence: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12 },
  evidenceText: { color: C.blue, fontSize: 12, fontWeight: '800' },
  noEvidence: { color: C.muted, fontSize: 11, marginTop: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 43, borderRadius: 10 },
  reject: { backgroundColor: '#49202B' },
  approve: { backgroundColor: C.blue },
  buttonText: { color: C.text, fontSize: 12, fontWeight: '900' },
});
