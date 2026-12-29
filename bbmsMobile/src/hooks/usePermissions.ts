import { useState, useEffect } from 'react';
import { Platform, Alert, Linking } from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'expo-camera';

type PermissionType = 'camera' | 'gallery' | 'location' | 'notification';

interface PermissionState {
  camera: boolean;
  gallery: boolean;
  location: boolean;
  notification: boolean;
}

export const usePermissions = () => {
  const [permissions, setPermissions] = useState<PermissionState>({
    camera: false,
    gallery: false,
    location: false,
    notification: false,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    checkAllPermissions();
  }, []);

  const checkAllPermissions = async () => {
    setIsLoading(true);
    try {
      const [camera, gallery, location] = await Promise.all([
        checkCameraPermission(),
        checkGalleryPermission(),
        checkLocationPermission(),
      ]);

      setPermissions({
        camera,
        gallery,
        location,
        notification: false,
      });
    } catch (error) {
      console.error('Error checking permissions:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const checkCameraPermission = async (): Promise<boolean> => {
    try {
      const { status } = await Camera.requestCameraPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.error('Error checking camera permission:', error);
      return false;
    }
  };

  const checkGalleryPermission = async (): Promise<boolean> => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.error('Error checking gallery permission:', error);
      return false;
    }
  };

  const checkLocationPermission = async (): Promise<boolean> => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.error('Error checking location permission:', error);
      return false;
    }
  };

  const requestPermission = async (type: PermissionType): Promise<boolean> => {
    let granted = false;

    try {
      switch (type) {
        case 'camera': {
          const { status } = await Camera.requestCameraPermissionsAsync();
          granted = status === 'granted';
          break;
        }
        case 'gallery': {
          const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          granted = status === 'granted';
          break;
        }
        case 'location': {
          const { status } = await Location.requestForegroundPermissionsAsync();
          granted = status === 'granted';
          break;
        }
        case 'notification': {
          granted = true;
          break;
        }
      }
    } catch (error) {
      console.error(`Error requesting ${type} permission:`, error);
      granted = false;
    }

    setPermissions((prev) => ({ ...prev, [type]: granted }));

    if (!granted) {
      Alert.alert(
        'Permission Required',
        `Please enable ${type} permission in settings to use this feature.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
    }

    return granted;
  };

  const requestCamera = () => requestPermission('camera');
  const requestGallery = () => requestPermission('gallery');
  const requestLocation = () => requestPermission('location');

  const checkPermission = (type: PermissionType): boolean => {
    return permissions[type];
  };

  return {
    permissions,
    isLoading,
    checkCameraPermission,
    checkGalleryPermission,
    checkLocationPermission,
    requestPermission,
    requestCamera,
    requestGallery,
    requestLocation,
    checkPermission,
  };
};

export default usePermissions;