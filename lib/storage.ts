import AsyncStorage from '@react-native-async-storage/async-storage'

const STORAGE_KEYS = {
  USER_ID: '@sanka_user_id',
  USER_NAME: '@sanka_user_name',
  CURRENT_TRIP_ID: '@sanka_current_trip_id',
  ONBOARDING_COMPLETE: '@sanka_onboarding_complete',
}

export const storageService = {
  // User ID
  async setUserId(userId: string) {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.USER_ID, userId)
    } catch (error) {
      console.error('Error saving user ID:', error)
    }
  },

  async getUserId(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(STORAGE_KEYS.USER_ID)
    } catch (error) {
      console.error('Error getting user ID:', error)
      return null
    }
  },

  // User Name
  async setUserName(userName: string) {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.USER_NAME, userName)
    } catch (error) {
      console.error('Error saving user name:', error)
    }
  },

  async getUserName(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(STORAGE_KEYS.USER_NAME)
    } catch (error) {
      console.error('Error getting user name:', error)
      return null
    }
  },

  // Current Trip ID
  async setCurrentTripId(tripId: string) {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.CURRENT_TRIP_ID, tripId)
    } catch (error) {
      console.error('Error saving trip ID:', error)
    }
  },

  async getCurrentTripId(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(STORAGE_KEYS.CURRENT_TRIP_ID)
    } catch (error) {
      console.error('Error getting trip ID:', error)
      return null
    }
  },

  // Onboarding Status
  async setOnboardingComplete(complete: boolean) {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_COMPLETE, complete.toString())
    } catch (error) {
      console.error('Error saving onboarding status:', error)
    }
  },

  async isOnboardingComplete(): Promise<boolean> {
    try {
      const value = await AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_COMPLETE)
      return value === 'true'
    } catch (error) {
      console.error('Error getting onboarding status:', error)
      return false
    }
  },

  // Clear all user data (logout)
  async clearUserData() {
    try {
      await AsyncStorage.multiRemove([
        STORAGE_KEYS.USER_ID,
        STORAGE_KEYS.USER_NAME,
        STORAGE_KEYS.CURRENT_TRIP_ID,
        STORAGE_KEYS.ONBOARDING_COMPLETE,
      ])
    } catch (error) {
      console.error('Error clearing user data:', error)
    }
  },
}
