import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ChannelProfileType,
  ClientRoleType,
  createAgoraRtcEngine,
  RtcSurfaceView,
} from 'react-native-agora';
import { supabase } from './supabase';

export default function CallOverlay({ conversationId, callId, callType = 'video', peerName = 'WorldLink member', onEnd }) {
  const engineRef = useRef(null);
  const handlerRef = useRef(null);
  const endingRef = useRef(false);
  const [connecting, setConnecting] = useState(true);
  const [joined, setJoined] = useState(false);
  const [remoteUid, setRemoteUid] = useState(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(callType !== 'video');
  const [speakerOn, setSpeakerOn] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;

    const start = async () => {
      try {
        if (Platform.OS === 'android') {
          const permissions = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
          if (callType === 'video') permissions.push(PermissionsAndroid.PERMISSIONS.CAMERA);
          const result = await PermissionsAndroid.requestMultiple(permissions);
          const denied = permissions.some(permission => result[permission] !== PermissionsAndroid.RESULTS.GRANTED);
          if (denied) throw new Error('Allow WorldLink to use your microphone' + (callType === 'video' ? ' and camera.' : '.'));
        }

        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData?.session?.access_token) {
          throw new Error('Your session has expired. Sign in again to call.');
        }

        if (!callId) throw new Error('The call ID is missing. Please end this call and try again.');
        const { data: tokenData, error: tokenError } = await supabase.functions.invoke('agora-token', {
          body: { conversationId, callId, callType },
        });
        if (tokenError) throw tokenError;
        if (!tokenData?.token || !tokenData?.appId || !tokenData?.channelName || !tokenData?.uid) {
          throw new Error(tokenData?.error || 'The secure call session could not be prepared.');
        }

        const engine = createAgoraRtcEngine();
        engineRef.current = engine;
        await engine.initialize({ appId: tokenData.appId });
        engine.setChannelProfile(ChannelProfileType.ChannelProfileCommunication);
        engine.enableAudio();
        engine.setDefaultAudioRouteToSpeakerphone(true);

        if (callType === 'video') {
          engine.enableVideo();
          engine.startPreview();
        }

        const handler = {
          onJoinChannelSuccess: () => {
            if (mounted) {
              setJoined(true);
              setConnecting(false);
            }
          },
          onUserJoined: (_connection, uid) => {
            if (mounted) setRemoteUid(uid);
          },
          onUserOffline: (_connection, uid) => {
            if (mounted) setRemoteUid(current => current === uid ? null : current);
          },
          onError: code => {
            if (mounted) setError('Call connection error (' + code + ').');
          },
        };
        handlerRef.current = handler;
        engine.registerEventHandler(handler);

        await engine.joinChannel(tokenData.token, tokenData.channelName, tokenData.uid, {
          clientRoleType: ClientRoleType.ClientRoleBroadcaster,
          channelProfile: ChannelProfileType.ChannelProfileCommunication,
          publishCameraTrack: callType === 'video',
          publishMicrophoneTrack: true,
          autoSubscribeAudio: true,
          autoSubscribeVideo: callType === 'video',
        });
      } catch (e) {
        if (mounted) {
          setError(e?.message || 'Could not start the call.');
          setConnecting(false);
        }
      }
    };

    start();

    return () => {
      mounted = false;
      const engine = engineRef.current;
      engineRef.current = null;
      if (engine) {
        try { engine.leaveChannel(); } catch (_) {}
        try {
          if (handlerRef.current) engine.unregisterEventHandler(handlerRef.current);
        } catch (_) {}
        try { engine.release(); } catch (_) {}
      }
    };
  }, [conversationId, callType]);

  const endCall = () => {
    if (endingRef.current) return;
    endingRef.current = true;
    onEnd?.();
  };

  const toggleMute = () => {
    const next = !muted;
    engineRef.current?.muteLocalAudioStream(next);
    setMuted(next);
  };

  const toggleCamera = () => {
    const next = !cameraOff;
    engineRef.current?.muteLocalVideoStream(next);
    setCameraOff(next);
  };

  const switchCamera = () => {
    engineRef.current?.switchCamera();
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    engineRef.current?.setEnableSpeakerphone(next);
    setSpeakerOn(next);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={endCall} statusBarTranslucent>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.name}>{peerName}</Text>
          <Text style={styles.status}>{error || (connecting ? 'Connecting securely…' : joined ? (remoteUid ? 'Connected' : 'Waiting for the other person…') : 'Preparing call…')}</Text>
        </View>

        {callType === 'video' ? (
          <View style={styles.videoArea}>
            {remoteUid ? (
              <RtcSurfaceView style={styles.remoteVideo} canvas={{ uid: remoteUid }} />
            ) : (
              <View style={styles.waiting}>
                <Ionicons name="videocam-outline" size={54} color="#9dbbff" />
                <Text style={styles.waitingText}>{error || 'Waiting for the other person to join'}</Text>
              </View>
            )}
            <View style={styles.localVideo}>
              {!cameraOff ? (
                <RtcSurfaceView style={styles.localSurface} canvas={{ uid: 0 }} />
              ) : (
                <View style={styles.cameraOff}>
                  <Ionicons name="videocam-off" size={28} color="#fff" />
                </View>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.audioArea}>
            <View style={styles.avatar}><Ionicons name="person" size={48} color="#dbeafe" /></View>
            <Text style={styles.audioName}>{peerName}</Text>
            <Text style={styles.waitingText}>{error || (connecting ? 'Connecting…' : remoteUid ? 'In call' : 'Waiting for the other person…')}</Text>
          </View>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.controls}>
          <TouchableOpacity style={[styles.control, muted && styles.controlActive]} onPress={toggleMute}>
            <Ionicons name={muted ? 'mic-off' : 'mic'} size={24} color="#fff" />
            <Text style={styles.controlLabel}>{muted ? 'Unmute' : 'Mute'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.control, speakerOn && styles.controlActive]} onPress={toggleSpeaker}>
            <Ionicons name={speakerOn ? 'volume-high' : 'volume-low'} size={24} color="#fff" />
            <Text style={styles.controlLabel}>Speaker</Text>
          </TouchableOpacity>
          {callType === 'video' ? (
            <>
              <TouchableOpacity style={[styles.control, cameraOff && styles.controlActive]} onPress={toggleCamera}>
                <Ionicons name={cameraOff ? 'videocam-off' : 'videocam'} size={24} color="#fff" />
                <Text style={styles.controlLabel}>{cameraOff ? 'Camera on' : 'Camera off'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.control} onPress={switchCamera}>
                <Ionicons name="camera-reverse" size={24} color="#fff" />
                <Text style={styles.controlLabel}>Flip</Text>
              </TouchableOpacity>
            </>
          ) : null}
          <TouchableOpacity style={styles.endButton} onPress={endCall}>
            <Ionicons name="call" size={25} color="#fff" />
            <Text style={styles.controlLabel}>End</Text>
          </TouchableOpacity>
        </View>
        {connecting ? <ActivityIndicator color="#9dbbff" style={styles.spinner} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000', paddingTop: Platform.OS === 'android' ? 38 : 54 },
  header: { alignItems: 'center', paddingVertical: 12 },
  name: { color: '#fff', fontSize: 22, fontWeight: '800' },
  status: { color: '#c7d7f7', marginTop: 6, fontSize: 13 },
  videoArea: { flex: 1, margin: 0, borderRadius: 0, overflow: 'hidden', backgroundColor: '#080808' },
  remoteVideo: { width: '100%', height: '100%' },
  waiting: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 25 },
  waitingText: { color: '#dbeafe', textAlign: 'center', marginTop: 12 },
  localVideo: { position: 'absolute', right: 14, top: 14, width: 112, height: 160, borderRadius: 16, overflow: 'hidden', backgroundColor: '#243b60', borderWidth: 1, borderColor: '#8fb2ff' },
  localSurface: { width: '100%', height: '100%' },
  cameraOff: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  audioArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 116, height: 116, borderRadius: 58, backgroundColor: '#1e3a66', alignItems: 'center', justifyContent: 'center' },
  audioName: { color: '#fff', fontSize: 23, fontWeight: '700', marginTop: 22 },
  error: { color: '#fca5a5', textAlign: 'center', paddingHorizontal: 20 },
  controls: { flexDirection: 'row', flexWrap: 'nowrap', justifyContent: 'space-around', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 28, backgroundColor: '#111111', borderTopLeftRadius: 30, borderTopRightRadius: 30 },
  control: { width: 54, height: 58, borderRadius: 18, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  controlActive: { backgroundColor: '#31558e' },
  endButton: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#ff3045', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  controlLabel: { color: '#fff', fontSize: 10, fontWeight: '700', marginTop: 4 },
  spinner: { position: 'absolute', top: 110, alignSelf: 'center' },
});
