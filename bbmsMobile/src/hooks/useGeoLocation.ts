import { useState, useEffect } from 'react';
import { Platform, Alert } from 'react-native';
import * as Location from 'expo-location';

interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  altitude?: number;
  timestamp?: number;
}

export const useGeoLocation = () => {
  const [location, setLocation] = useState<LocationData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [permissionGranted, setPermissionGranted] = useState(false);

  useEffect(() => {
    requestLocationPermission();
  }, []);

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      const granted = status === 'granted';
      setPermissionGranted(granted);

      if (granted) {
        getCurrentLocation();
      } else {
        setErrorMsg('Location permission denied');
        setIsLoading(false);
      }
    } catch (error) {
      console.error('Error requesting location permission:', error);
      setErrorMsg('Failed to get location permission');
      setIsLoading(false);
    }
  };

  const getCurrentLocation = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLocation({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        altitude: location.coords.altitude || undefined,
        timestamp: location.timestamp,
      });
      setErrorMsg(null);
    } catch (error) {
      console.error('Error getting location:', error);
      setErrorMsg('Failed to get current location');
    } finally {
      setIsLoading(false);
    }
  };

  const watchLocation = async (callback: (location: LocationData) => void) => {
    if (!permissionGranted) {
      Alert.alert('Permission Required', 'Location permission is required');
      return null;
    }

    try {
      const subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 5000,
          distanceInterval: 10,
        },
        (location) => {
          const data: LocationData = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy,
            altitude: location.coords.altitude || undefined,
            timestamp: location.timestamp,
          };
          setLocation(data);
          callback(data);
        }
      );
      return subscription;
    } catch (error) {
      console.error('Error watching location:', error);
      return null;
    }
  };

  const getAddressFromCoords = async (latitude: number, longitude: number) => {
    try {
      const address = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      if (address && address.length > 0) {
        const { street, district, city, region, country } = address[0];
        return {
          street: street || '',
          district: district || '',
          city: city || '',
          region: region || '',
          country: country || '',
          fullAddress: [street, district, city, region, country]
            .filter(Boolean)
            .join(', '),
        };
      }
      return null;
    } catch (error) {
      console.error('Error getting address:', error);
      return null;
    }
  };

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  return {
    location,
    errorMsg,
    isLoading,
    permissionGranted,
    getCurrentLocation,
    watchLocation,
    getAddressFromCoords,
    calculateDistance,
    requestLocationPermission,
  };
};

export default useGeoLocation;