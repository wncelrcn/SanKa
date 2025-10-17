/**
 * Simplified Audio Chatbot - New Architecture with Multilingual Support
 * 
 * Flow:
 * 1. User taps mic → records audio
 * 2. Upload audio → transcribe → detect language → switch app language
 * 3. Display response + play TTS in detected language
 * 4. Repeat conversation
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Animated,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import TranslatedText from '../components/TranslatedText';
import { storageService } from '../lib/storage';
import { useMultilingualChatbot } from '../lib/multilingualChatbotIntegration';
import { useMultilingual } from '../lib/MultilingualContext';
import {
  startRecording,
  stopRecording,
  sendChatMessage,
  playTextToSpeech,
  stopTextToSpeech,
  cleanup,
  type ChatMessage,
  type ChatResponse,
  type TripContext,
} from '../lib/audioChat';

// ═══════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════

export default function AudioChatbot() {
  // Multilingual Integration
  const {
    processUserVoice,
    speakResponse,
    currentLanguage,
    currentLanguageName,
    isProcessing: isLanguageProcessing,
  } = useMultilingualChatbot();
  
  const { currentLanguageFlag, detectionHistory } = useMultilingual();

  // State
  const [userName, setUserName] = useState('Guest');
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tripContext, setTripContext] = useState<TripContext>({});
  const [currentStatus, setCurrentStatus] = useState('Tap to speak');

  // Animation
  const pulseAnim = React.useRef(new Animated.Value(1)).current;

  // ═══════════════════════════════════════════════════════════
  // LIFECYCLE
  // ═══════════════════════════════════════════════════════════

  useEffect(() => {
    loadUserData();
    requestAudioPermissions();
    
    return () => {
      cleanup();
    };
  }, []);

  useEffect(() => {
    if (isRecording) {
      startPulseAnimation();
    } else {
      stopPulseAnimation();
    }
  }, [isRecording]);

  // ═══════════════════════════════════════════════════════════
  // SETUP
  // ═══════════════════════════════════════════════════════════

  const loadUserData = async () => {
    try {
      const name = await storageService.getUserName();
      if (name) setUserName(name);
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const requestAudioPermissions = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Microphone Access Required',
          'Please enable microphone access to use voice chat.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('Error requesting audio permissions:', error);
    }
  };

  // ═══════════════════════════════════════════════════════════
  // ANIMATIONS
  // ═══════════════════════════════════════════════════════════

  const startPulseAnimation = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const stopPulseAnimation = () => {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
  };

  // ═══════════════════════════════════════════════════════════
  // VOICE INTERACTION
  // ═══════════════════════════════════════════════════════════

  const handleMicPress = async () => {
    if (isRecording) {
      await handleStopRecording();
    } else {
      await handleStartRecording();
    }
  };

  const handleStartRecording = async () => {
    try {
      setCurrentStatus('Listening...');
      setIsRecording(true);
      await startRecording();
      console.log('🎤 Recording started');
    } catch (error) {
      console.error('Error starting recording:', error);
      setIsRecording(false);
      setCurrentStatus('Tap to speak');
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  const handleStopRecording = async () => {
    try {
      setCurrentStatus('Processing...');
      setIsRecording(false);
      setIsProcessing(true);

      // Stop recording and get audio URI
      const audioUri = await stopRecording();
      
      if (!audioUri) {
        throw new Error('No audio recorded');
      }

      console.log('🎤 Recording stopped, processing with multilingual detection...');

      // ═══════════════════════════════════════════════════════════
      // MULTILINGUAL MAGIC: Detect language and transcribe
      // ═══════════════════════════════════════════════════════════
      const { text: transcript, languageName, confidence } = await processUserVoice(audioUri);
      
      console.log(`✨ Detected ${languageName} (${confidence} confidence): "${transcript}"`);
      setCurrentStatus(`Detected ${languageName}...`);

      // Send to LLM with trip context - now includes detected language
      const response: ChatResponse = await sendChatMessage({
        audioUri,
        tripContext,
        language: currentLanguage, // Use detected language
        conversationHistory: messages,
      });

      // Add messages to chat
      const userMsg: ChatMessage = {
        role: 'user',
        content: transcript || response.transcript || 'Audio message',
        timestamp: new Date(),
      };

      const aiMsg: ChatMessage = {
        role: 'assistant',
        content: response.text,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, userMsg, aiMsg]);

      // Update trip context with extracted data
      if (response.extractedData) {
        setTripContext(prev => ({ ...prev, ...response.extractedData }));
      }

      // ═══════════════════════════════════════════════════════════
      // MULTILINGUAL SPEECH: Speak in detected language
      // ═══════════════════════════════════════════════════════════
      setCurrentStatus(`Speaking in ${languageName}...`);
      setIsSpeaking(true);
      
      // Use multilingual TTS with correct voice for language
      await speakResponse(response.text, (current, total) => {
        console.log(`Speaking segment ${current}/${total}`);
      });
      
      setIsSpeaking(false);
      setCurrentStatus('Tap to speak');

      // Handle actions
      if (response.action === 'show_recommendations') {
        // Navigate to recommendations or show in-app
        console.log('✨ Ready to show recommendations');
        // TODO: Navigate or trigger recommendations
      }

    } catch (error) {
      console.error('Error processing voice:', error);
      Alert.alert('Error', 'Failed to process your message. Please try again.');
    } finally {
      setIsProcessing(false);
      setCurrentStatus('Tap to speak');
    }
  };

  const handleStopSpeaking = async () => {
    await stopTextToSpeech();
    setIsSpeaking(false);
    setCurrentStatus('Tap to speak');
  };

  // ═══════════════════════════════════════════════════════════
  // UI HELPERS
  // ═══════════════════════════════════════════════════════════

  const renderMessage = (msg: ChatMessage, index: number) => {
    const isUser = msg.role === 'user';
    
    return (
      <View
        key={index}
        style={[
          styles.messageBubble,
          isUser ? styles.userBubble : styles.aiBubble,
        ]}
      >
        <Text style={[styles.messageText, isUser && styles.userText]}>
          {msg.content}
        </Text>
        <Text style={styles.timestamp}>
          {msg.timestamp.toLocaleTimeString('en-PH', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
    );
  };

  // ═══════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          <Text style={styles.title}>Voice Chat</Text>
          <Text style={styles.subtitle}>with SanKa</Text>
        </View>
        <View style={styles.languageIndicator}>
          <Text style={styles.languageFlag}>{currentLanguageFlag}</Text>
          <Text style={styles.languageName}>{currentLanguageName}</Text>
        </View>
      </View>

      {/* Chat Messages */}
      <ScrollView
        style={styles.messagesContainer}
        contentContainerStyle={styles.messagesContent}
      >
        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="mic-outline" size={64} color="#cbd5e1" />
            <Text style={styles.emptyText}>
              Hi {userName}! I'm SanKa, your travel buddy.
            </Text>
            <Text style={styles.emptySubtext}>
              Tap the mic to start planning your trip!
            </Text>
          </View>
        ) : (
          messages.map((msg, idx) => renderMessage(msg, idx))
        )}
      </ScrollView>

      {/* Status Bar */}
      <View style={styles.statusBar}>
        <View style={styles.statusIndicator}>
          {isProcessing && (
            <ActivityIndicator size="small" color="#51B4EB" />
          )}
          <Text style={styles.statusText}>{currentStatus}</Text>
        </View>

        {/* Trip Context Preview */}
        {tripContext.destination && (
          <View style={styles.contextPreview}>
            <Ionicons name="location" size={14} color="#64748b" />
            <Text style={styles.contextText}>{tripContext.destination}</Text>
            {tripContext.budget && (
              <>
                <Ionicons name="cash-outline" size={14} color="#64748b" />
                <Text style={styles.contextText}>₱{tripContext.budget}</Text>
              </>
            )}
          </View>
        )}
      </View>

      {/* Voice Controls */}
      <View style={styles.controlsContainer}>
        {/* Main Mic Button */}
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <TouchableOpacity
            style={[
              styles.micButton,
              isRecording && styles.micButtonRecording,
              isProcessing && styles.micButtonProcessing,
            ]}
            onPress={handleMicPress}
            disabled={isProcessing || isSpeaking}
          >
            {isProcessing ? (
              <ActivityIndicator size="large" color="#ffffff" />
            ) : (
              <Ionicons
                name={isRecording ? 'stop' : 'mic'}
                size={40}
                color="#ffffff"
              />
            )}
          </TouchableOpacity>
        </Animated.View>

        {/* Stop Speaking Button */}
        {isSpeaking && (
          <TouchableOpacity
            style={styles.stopButton}
            onPress={handleStopSpeaking}
          >
            <Ionicons name="volume-mute" size={24} color="#dc2626" />
            <Text style={styles.stopButtonText}>Stop</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Instructions */}
      <View style={styles.instructionsContainer}>
        <Text style={styles.instructions}>
          {isRecording
            ? 'Release to send'
            : isSpeaking
            ? 'AI is speaking...'
            : 'Tap and hold to speak'}
        </Text>
      </View>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1e293b',
    fontFamily: 'Poppins-Bold',
  },
  subtitle: {
    fontSize: 14,
    color: '#64748b',
    fontFamily: 'Poppins',
  },
  headerRight: {
    width: 40,
  },
  languageIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  languageFlag: {
    fontSize: 18,
  },
  languageName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e293b',
    fontFamily: 'Poppins-SemiBold',
  },

  // Messages
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 20,
    paddingBottom: 40,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1e293b',
    marginTop: 20,
    fontFamily: 'Poppins-SemiBold',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 8,
    fontFamily: 'Poppins',
  },
  messageBubble: {
    maxWidth: '80%',
    padding: 16,
    borderRadius: 20,
    marginBottom: 12,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#51B4EB',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#1e293b',
    fontFamily: 'Poppins',
  },
  userText: {
    color: '#ffffff',
  },
  timestamp: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 4,
    fontFamily: 'Poppins',
  },

  // Status Bar
  statusBar: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    fontSize: 14,
    color: '#64748b',
    fontFamily: 'Poppins',
  },
  contextPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  contextText: {
    fontSize: 12,
    color: '#64748b',
    fontFamily: 'Poppins',
  },

  // Controls
  controlsContainer: {
    alignItems: 'center',
    paddingVertical: 30,
    gap: 16,
  },
  micButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#51B4EB',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#51B4EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  micButtonRecording: {
    backgroundColor: '#dc2626',
    shadowColor: '#dc2626',
  },
  micButtonProcessing: {
    backgroundColor: '#94a3b8',
    shadowColor: '#94a3b8',
  },
  stopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#fef2f2',
    borderRadius: 20,
  },
  stopButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#dc2626',
    fontFamily: 'Poppins-SemiBold',
  },

  // Instructions
  instructionsContainer: {
    alignItems: 'center',
    paddingBottom: 40,
  },
  instructions: {
    fontSize: 13,
    color: '#94a3b8',
    fontFamily: 'Poppins',
  },
});
