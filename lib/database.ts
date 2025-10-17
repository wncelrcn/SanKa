import { supabase } from './supabase'

// User Management
export const userService = {
  // Create a new user during onboarding
  async createUser(name: string) {
    try {
      const { data, error } = await supabase
        .from('users')
        .insert([{ name }])
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error creating user:', error)
      return { data: null, error }
    }
  },

  // Get user by ID
  async getUserById(userId: string) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching user:', error)
      return { data: null, error }
    }
  },

  // Update user name
  async updateUser(userId: string, name: string) {
    try {
      const { data, error } = await supabase
        .from('users')
        .update({ name })
        .eq('id', userId)
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error updating user:', error)
      return { data: null, error }
    }
  },

  // Get user by name (for login)
  async getUserByName(name: string) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .ilike('name', name) // Case-insensitive match
        .maybeSingle() // Returns null if no rows found, doesn't throw error

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching user by name:', error)
      return { data: null, error }
    }
  },

  // Check if user is a partner
  async checkPartnerStatus(userId: string) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('partner')
        .eq('id', userId)
        .single()

      if (error) throw error
      return { isPartner: data?.partner || false, error: null }
    } catch (error) {
      console.error('Error checking partner status:', error)
      return { isPartner: false, error }
    }
  }
}

// Trip Management
export const tripService = {
  // Create a new trip
  async createTrip(userId: string, setAsCurrent: boolean = true) {
    try {
      // Note: We no longer automatically set other trips to false
      // Users can have multiple upcoming trips until they manually mark them as done
      
      const { data, error } = await supabase
        .from('trips')
        .insert([{ user_id: userId, current_trip: setAsCurrent }])
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error creating trip:', error)
      return { data: null, error }
    }
  },

  // Save complete trip with itinerary data
  async saveTrip(tripData: {
    id?: string;
    user_id?: string;
    destination: string;
    days_hours: string;
    selected_items: any[];
    total_cost: number;
    current_trip?: boolean;
    trip_info: any;
    rating?: number;
  }) {
    try {
      // If trip ID is provided, update the existing trip
      if (tripData.id) {
        const tripId = tripData.id;
        const updateData = { ...tripData };
        delete updateData.id; // Remove id from update data

        const { data, error } = await supabase
          .from('trips')
          .update(updateData)
          .eq('id', tripId)
          .select()
          .single()

        if (error) throw error
        return { data, error: null }
      } else {
        // Otherwise, insert a new trip
        const { data, error } = await supabase
          .from('trips')
          .insert([tripData])
          .select()
          .single()

        if (error) throw error
        return { data, error: null }
      }
    } catch (error) {
      console.error('Error saving trip:', error)
      return { data: null, error }
    }
  },

  // Get current trip for user
  async getCurrentTrip(userId: string) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', userId)
        .eq('current_trip', true)
        .single()

      if (error && error.code !== 'PGRST116') throw error // PGRST116 = no rows returned
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching current trip:', error)
      return { data: null, error }
    }
  },

  // Get all trips for user
  async getUserTrips(userId: string) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching user trips:', error)
      return { data: null, error }
    }
  },

  // Get recent trips (for dashboard)
  async getRecentTrips(limit: number = 3) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching recent trips:', error)
      return { data: null, error }
    }
  },

  // Get recent trips for a specific user (for dashboard)
  async getRecentTripsByUser(userId: string, limit: number = 3) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', userId)
        .eq('current_trip', true)
        .order('created_at', { ascending: false })
        .limit(limit)

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching recent trips by user:', error)
      return { data: null, error }
    }
  },

  // Get completed trips for a specific user (for history)
  async getCompletedTripsByUser(userId: string) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('user_id', userId)
        .eq('current_trip', false)
        .order('created_at', { ascending: false })

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching completed trips by user:', error)
      return { data: null, error }
    }
  },

  // Get trip by ID
  async getTripById(tripId: string) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .eq('id', tripId)
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching trip:', error)
      return { data: null, error }
    }
  },

  // Mark trip as done (set current_trip to false)
  async markTripAsDone(tripId: string) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .update({ current_trip: false })
        .eq('id', tripId)
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error marking trip as done:', error)
      return { data: null, error }
    }
  },

  // Update trip rating
  async updateTripRating(tripId: string, rating: number) {
    try {
      const { data, error } = await supabase
        .from('trips')
        .update({ rating })
        .eq('id', tripId)
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error updating trip rating:', error)
      return { data: null, error }
    }
  },

  // Set a trip as current
  async setCurrentTrip(userId: string, tripId: string) {
    try {
      // Unset all current trips for user
      await supabase
        .from('trips')
        .update({ current_trip: false })
        .eq('user_id', userId)

      // Set the specified trip as current
      const { data, error } = await supabase
        .from('trips')
        .update({ current_trip: true })
        .eq('id', tripId)
        .eq('user_id', userId)
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error setting current trip:', error)
      return { data: null, error }
    }
  },

  // Save commute routes for a trip
  async saveRoutes(tripId: string, routeData: any, locations: any) {
    try {
      // Check if routes already exist for this trip
      const { data: existing } = await supabase
        .from('trip_routes')
        .select('id')
        .eq('trip_id', tripId)
        .single()

      if (existing) {
        // Update existing routes
        const { data, error } = await supabase
          .from('trip_routes')
          .update({
            route_data: routeData,
            locations: locations,
            updated_at: new Date().toISOString()
          })
          .eq('trip_id', tripId)
          .select()
          .single()

        if (error) throw error
        return { data, error: null }
      } else {
        // Insert new routes
        const { data, error } = await supabase
          .from('trip_routes')
          .insert([{
            trip_id: tripId,
            route_data: routeData,
            locations: locations
          }])
          .select()
          .single()

        if (error) throw error
        return { data, error: null }
      }
    } catch (error) {
      console.error('Error saving routes:', error)
      return { data: null, error }
    }
  },

  // Get saved routes for a trip
  async getRoutes(tripId: string) {
    try {
      const { data, error } = await supabase
        .from('trip_routes')
        .select('*')
        .eq('trip_id', tripId)
        .single()

      if (error && error.code !== 'PGRST116') throw error // PGRST116 = no rows
      return { data, error: null }
    } catch (error) {
      console.error('Error fetching routes:', error)
      return { data: null, error }
    }
  },

  // Delete routes for a trip (useful for regeneration)
  async deleteRoutes(tripId: string) {
    try {
      const { error } = await supabase
        .from('trip_routes')
        .delete()
        .eq('trip_id', tripId)

      if (error) throw error
      return { error: null }
    } catch (error) {
      console.error('Error deleting routes:', error)
      return { error }
    }
  }
}

// Helper function to transform database place to app format
const transformPlace = (dbPlace: any) => {
  if (!dbPlace) return null
  
  return {
    id: dbPlace.id,
    Name: dbPlace.name,
    Address: dbPlace.address,
    About: dbPlace.about,
    Image: [] as string[], // Will be populated from places_images table
    Details: {
      OpeningHours: dbPlace.opening_hours || 'Contact for hours',
      EstimatedVisit: dbPlace.estimated_visit || '1-2 hours',
      Price: dbPlace.price_range || '₱1,500',
    },
    WhatsIncluded: dbPlace.whats_included || [],
    category: dbPlace.category,
    location: dbPlace.location,
    latitude: dbPlace.latitude || null,
    longitude: dbPlace.longitude || null,
  }
}

// Place Management
export const placeService = {
  // Get all places with images
  async getAllPlaces() {
    try {
      // First get all places
      const { data: places, error: placesError } = await supabase
        .from('places')
        .select('*')
        .order('name')

      if (placesError) throw placesError
      
      // Get all images
      const { data: images, error: imagesError } = await supabase
        .from('places_images')
        .select('*')
        .order('display_order')
      
      if (imagesError) console.error('Error fetching images:', imagesError)
      
      // Transform and combine
      const transformedPlaces = places?.map(place => {
        const transformed = transformPlace(place)
        if (!transformed) return null
        
        // Add images for this place from places_images table
        const placeImages = images?.filter(img => img.place_id === place.id) || []
        transformed.Image = placeImages.map(img => img.filename)
        
        return transformed
      }).filter(p => p !== null) || []

      return { data: transformedPlaces, error: null }
    } catch (error) {
      console.error('Error fetching places:', error)
      return { data: null, error }
    }
  },

  // Get places by category
  async getPlacesByCategory(category: string) {
    try {
      const { data: places, error: placesError } = await supabase
        .from('places')
        .select('*')
        .eq('category', category)
        .order('name')

      if (placesError) throw placesError
      
      // Get all images
      const { data: images, error: imagesError } = await supabase
        .from('places_images')
        .select('*')
        .order('display_order')
      
      if (imagesError) console.error('Error fetching images:', imagesError)
      
      // Transform and combine
      const transformedPlaces = places?.map(place => {
        const transformed = transformPlace(place)
        if (!transformed) return null
        
        // Add images for this place from places_images table
        const placeImages = images?.filter(img => img.place_id === place.id) || []
        transformed.Image = placeImages.map(img => img.filename)
        
        return transformed
      }).filter(p => p !== null) || []

      return { data: transformedPlaces, error: null }
    } catch (error) {
      console.error('Error fetching places by category:', error)
      return { data: null, error }
    }
  },

  // Get place by ID
  async getPlaceById(placeId: string) {
    try {
      const { data: place, error: placeError } = await supabase
        .from('places')
        .select('*')
        .eq('id', placeId)
        .single()

      if (placeError) throw placeError
      
      // Get images for this place
      const { data: images, error: imagesError } = await supabase
        .from('places_images')
        .select('*')
        .eq('place_id', placeId)
        .order('display_order')
      
      if (imagesError) console.error('Error fetching images:', imagesError)
      
      // Transform
      const transformed = transformPlace(place)
      if (transformed) {
        // Add images from places_images table
        transformed.Image = images?.map(img => img.filename) || []
      }

      return { data: transformed, error: null }
    } catch (error) {
      console.error('Error fetching place:', error)
      return { data: null, error }
    }
  },

  // Get places by location
  async getPlacesByLocation(location: string) {
    try {
      const { data: places, error: placesError } = await supabase
        .from('places')
        .select('*')
        .eq('location', location)
        .order('name')

      if (placesError) throw placesError
      
      // Get all images
      const { data: images, error: imagesError } = await supabase
        .from('places_images')
        .select('*')
        .order('display_order')
      
      if (imagesError) console.error('Error fetching images:', imagesError)
      
      // Transform and combine
      const transformedPlaces = places?.map(place => {
        const transformed = transformPlace(place)
        if (!transformed) return null
        
        // Add images for this place
        // Check if place has image_url (business owner uploaded)
        if (place.image_url) {
          transformed.Image = [place.image_url]
        } else {
          // Otherwise use images from places_images table (default places)
          const placeImages = images?.filter(img => img.place_id === place.id) || []
          transformed.Image = placeImages.map(img => img.filename)
        }
        
        return transformed
      }).filter(p => p !== null) || []

      return { data: transformedPlaces, error: null }
    } catch (error) {
      console.error('Error fetching places by location:', error)
      return { data: null, error }
    }
  },

  // Search places by name
  async searchPlaces(searchTerm: string) {
    try {
      const { data: places, error: placesError } = await supabase
        .from('places')
        .select('*')
        .ilike('name', `%${searchTerm}%`)
        .order('name')

      if (placesError) throw placesError
      
      // Get all images
      const { data: images, error: imagesError } = await supabase
        .from('places_images')
        .select('*')
        .order('display_order')
      
      if (imagesError) console.error('Error fetching images:', imagesError)
      
      // Transform and combine
      const transformedPlaces = places?.map(place => {
        const transformed = transformPlace(place)
        if (!transformed) return null
        
        // Add images for this place
        const placeImages = images?.filter(img => img.place_id === place.id) || []
        transformed.Image = placeImages.map(img => img.filename)
        
        return transformed
      }).filter(p => p !== null) || []

      return { data: transformedPlaces, error: null }
    } catch (error) {
      console.error('Error searching places:', error)
      return { data: null, error }
    }
  },

  // Get unique locations from places table
  async getUniqueLocations() {
    try {
      const { data, error } = await supabase
        .from('places')
        .select('location')
        .order('location')

      if (error) throw error

      // Get unique locations and filter out null/empty values
      const uniqueLocations = data ? [...new Set(data.map(p => p.location).filter(Boolean))] : []
      
      return { data: uniqueLocations, error: null }
    } catch (error) {
      console.error('Error fetching unique locations:', error)
      return { data: null, error }
    }
  }
}

// User History Management
export const historyService = {
  // Add a place to user's history
  async addToHistory(userId: string, placeId: string) {
    try {
      const { data, error } = await supabase
        .from('user_history')
        .insert([{ user_id: userId, place_id: placeId }])
        .select()
        .single()

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      console.error('Error adding to history:', error)
      return { data: null, error }
    }
  },

  // Get user's history with place details
  async getUserHistory(userId: string) {
    try {
      const { data: history, error: historyError } = await supabase
        .from('user_history')
        .select(`
          *,
          places (*)
        `)
        .eq('user_id', userId)
        .order('visited_at', { ascending: false })

      if (historyError) throw historyError
      
      // Get all images
      const { data: images, error: imagesError } = await supabase
        .from('places_images')
        .select('*')
        .order('display_order')
      
      if (imagesError) console.error('Error fetching images:', imagesError)
      
      // Transform history with places
      const transformedHistory = history?.map(item => {
        const transformed = transformPlace(item.places)
        if (!transformed) return null
        
        // Add images for this place
        const placeImages = images?.filter(img => img.place_id === item.places.id) || []
        transformed.Image = placeImages.map(img => img.filename)
        
        return {
          ...item,
          places: transformed
        }
      }).filter(h => h !== null) || []

      return { data: transformedHistory, error: null }
    } catch (error) {
      console.error('Error fetching user history:', error)
      return { data: null, error }
    }
  },

  // Check if user has visited a place
  async hasVisited(userId: string, placeId: string) {
    try {
      const { data, error } = await supabase
        .from('user_history')
        .select('id')
        .eq('user_id', userId)
        .eq('place_id', placeId)
        .single()

      if (error && error.code !== 'PGRST116') throw error
      return { hasVisited: !!data, error: null }
    } catch (error) {
      console.error('Error checking visit status:', error)
      return { hasVisited: false, error }
    }
  },

  // Remove from history
  async removeFromHistory(historyId: string) {
    try {
      const { error } = await supabase
        .from('user_history')
        .delete()
        .eq('id', historyId)

      if (error) throw error
      return { error: null }
    } catch (error) {
      console.error('Error removing from history:', error)
      return { error }
    }
  }
}
