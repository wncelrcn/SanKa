// Test file to verify Supabase connection
import { supabase } from '../lib/supabase';

export const testSupabaseConnection = async () => {
  try {
    console.log('Testing Supabase connection...');
    
    // Test connection by trying to fetch from the trips table
    const { data, error } = await supabase
      .from('trips')
      .select('id')
      .limit(1);

    if (error) {
      console.error('Supabase connection error:', error);
      return false;
    }

    console.log('Supabase connection successful!');
    return true;
  } catch (err) {
    console.error('Unexpected error testing Supabase:', err);
    return false;
  }
};