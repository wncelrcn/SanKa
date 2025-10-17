import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

interface NavBarProps {
  currentPage: 'home' | 'plan' | 'history';
}

export default function NavBar({ currentPage }: NavBarProps) {
  const handleNavigation = (page: string) => {
    // Prevent navigation to the current page
    if (currentPage === page) {
      return;
    }
    
    switch (page) {
      case 'home':
        router.push('/dashboard');
        break;
      case 'plan':
        router.push('/questions');
        break;
      case 'history':
        router.push('/history');
        break;
    }
  };

  const getIconColor = (page: string) => {
    return currentPage === page ? '#51B4EB' : '#000000';
  };

  const getTextColor = (page: string) => {
    return currentPage === page ? '#51B4EB' : '#000000';
  };

  return (
    <View style={styles.container}>
      <View style={styles.navbar}>
        {/* Home Button */}
        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => handleNavigation('home')}
        >
          <Ionicons 
            name="home-outline" 
            size={24} 
            color={getIconColor('home')} 
          />
          <Text style={[styles.navText, { color: getTextColor('home') }]}>
            Home
          </Text>
        </TouchableOpacity>

        {/* Plan Button (Middle - Special) */}
        <TouchableOpacity 
          style={styles.planItem} 
          onPress={() => handleNavigation('plan')}
        >
          <Image 
            source={require('../assets/images/plan-icon.png')} 
            style={styles.planIcon}
            resizeMode="contain"
          />
          <Text style={[styles.navText, { color: getTextColor('plan') }]}>
            Plan
          </Text>
        </TouchableOpacity>

        {/* History Button */}
        <TouchableOpacity 
          style={styles.navItem} 
          onPress={() => handleNavigation('history')}
        >
          <Ionicons 
            name="time-outline" 
            size={24} 
            color={getIconColor('history')} 
          />
          <Text style={[styles.navText, { color: getTextColor('history') }]}>
            History
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 25,
  },
  navbar: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 25,
    paddingVertical: 12,
    paddingHorizontal: 20,
    justifyContent: 'space-around',
    alignItems: 'center',
    // Drop shadow effects
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    flex: 1,
  },
  planItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    flex: 1,
  },
  navText: {
    fontSize: 12,
    fontFamily: 'Poppins',
    fontWeight: '500',
    marginTop: 4,
  },
  planIcon: {
    width: 28,
    height: 28,
  },
});