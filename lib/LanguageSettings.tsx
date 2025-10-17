/**
 * Language Settings Component
 * Optional component for manual language selection
 * Can be added to settings page or as a modal
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMultilingual } from './MultilingualContext';
import { getAllSupportedLanguages } from './multilingualVoiceHandler';

interface LanguageSettingsProps {
  visible: boolean;
  onClose: () => void;
}

export function LanguageSettingsModal({ visible, onClose }: LanguageSettingsProps) {
  const { currentLanguage, switchLanguage, isProcessing } = useMultilingual();
  const languages = getAllSupportedLanguages();

  const handleSelectLanguage = async (languageCode: string) => {
    try {
      await switchLanguage(languageCode);
      onClose();
    } catch (error) {
      console.error('Error switching language:', error);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Select Language</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={28} color="#333" />
            </TouchableOpacity>
          </View>

          {/* Info */}
          <View style={styles.infoBox}>
            <Ionicons name="information-circle" size={20} color="#2196F3" />
            <Text style={styles.infoText}>
              Speak in any language and the app will automatically switch!
            </Text>
          </View>

          {/* Language List */}
          <FlatList
            data={languages}
            keyExtractor={(item) => item.isoCode}
            renderItem={({ item }) => {
              const isSelected = item.code === currentLanguage;
              return (
                <TouchableOpacity
                  style={[
                    styles.languageItem,
                    isSelected && styles.selectedItem,
                  ]}
                  onPress={() => handleSelectLanguage(item.code)}
                  disabled={isProcessing}
                >
                  <View style={styles.languageInfo}>
                    <Text style={styles.flag}>{item.flag}</Text>
                    <View style={styles.languageText}>
                      <Text style={styles.languageName}>{item.name}</Text>
                      <Text style={styles.nativeName}>{item.native}</Text>
                    </View>
                  </View>
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                  )}
                </TouchableOpacity>
              );
            }}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        </View>
      </View>
    </Modal>
  );
}

/**
 * Compact Language Selector Button
 * Can be added to any screen's header
 */
export function LanguageSelectorButton() {
  const [showModal, setShowModal] = useState(false);
  const { currentLanguageFlag, currentLanguageName } = useMultilingual();

  return (
    <>
      <TouchableOpacity
        style={styles.selectorButton}
        onPress={() => setShowModal(true)}
      >
        <Text style={styles.selectorFlag}>{currentLanguageFlag}</Text>
        <Text style={styles.selectorText}>{currentLanguageName}</Text>
        <Ionicons name="chevron-down" size={16} color="#666" />
      </TouchableOpacity>

      <LanguageSettingsModal
        visible={showModal}
        onClose={() => setShowModal(false)}
      />
    </>
  );
}

/**
 * Language Quick Switch Bar
 * Horizontal scrollable bar with most common languages
 */
export function LanguageQuickSwitch() {
  const { currentLanguage, switchLanguage } = useMultilingual();
  
  // Most common languages for quick access
  const quickLanguages = [
    { code: 'en-PH', flag: '🇬🇧', name: 'EN' },
    { code: 'ja', flag: '🇯🇵', name: 'JP' },
    { code: 'ko', flag: '🇰🇷', name: 'KR' },
    { code: 'tl', flag: '🇵🇭', name: 'TL' },
    { code: 'zh', flag: '🇨🇳', name: 'ZH' },
    { code: 'es', flag: '🇪🇸', name: 'ES' },
  ];

  return (
    <View style={styles.quickSwitchContainer}>
      {quickLanguages.map((lang) => {
        const isSelected = lang.code === currentLanguage;
        return (
          <TouchableOpacity
            key={lang.code}
            style={[
              styles.quickButton,
              isSelected && styles.quickButtonSelected,
            ]}
            onPress={() => switchLanguage(lang.code)}
          >
            <Text style={styles.quickFlag}>{lang.flag}</Text>
            <Text
              style={[
                styles.quickName,
                isSelected && styles.quickNameSelected,
              ]}
            >
              {lang.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 4,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    padding: 12,
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 8,
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#1976D2',
  },
  languageItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingHorizontal: 20,
  },
  selectedItem: {
    backgroundColor: '#F1F8E9',
  },
  languageInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flag: {
    fontSize: 32,
  },
  languageText: {
    gap: 2,
  },
  languageName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  nativeName: {
    fontSize: 14,
    color: '#666',
  },
  separator: {
    height: 1,
    backgroundColor: '#f0f0f0',
    marginLeft: 76,
  },

  // Selector button styles
  selectorButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  selectorFlag: {
    fontSize: 18,
  },
  selectorText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },

  // Quick switch styles
  quickSwitchContainer: {
    flexDirection: 'row',
    padding: 12,
    gap: 8,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  quickButton: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderRadius: 12,
    backgroundColor: '#f5f5f5',
    minWidth: 56,
    gap: 4,
  },
  quickButtonSelected: {
    backgroundColor: '#E8F5E9',
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  quickFlag: {
    fontSize: 24,
  },
  quickName: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666',
  },
  quickNameSelected: {
    color: '#2E7D32',
  },
});
