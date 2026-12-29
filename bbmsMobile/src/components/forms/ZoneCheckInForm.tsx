import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { TextInput, Button, RadioButton, Divider } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import zoneApi from '../../api/zone';

interface ZoneCheckInFormProps {
  onSubmit: (data: any) => void;
  loading?: boolean;
  submitLabel?: string;
  initialData?: any;
}

const ZoneCheckInForm: React.FC<ZoneCheckInFormProps> = ({
  onSubmit,
  loading = false,
  submitLabel = 'Submit Check-in',
  initialData = {},
}) => {
  const [gettingLocation, setGettingLocation] = useState(false);
  const [formData, setFormData] = useState({
    zone_id: initialData.zone_id || '',
    latitude: initialData.latitude || null,
    longitude: initialData.longitude || null,
    notes: initialData.notes || '',
    status: initialData.status || 'clear',
    findings: initialData.findings || '',
    attachments: initialData.attachments || [],
  });

  const [zones, setZones] = useState<any[]>([]);
  const [loadingZones, setLoadingZones] = useState(true);

  useEffect(() => {
    fetchZones();
  }, []);

  const fetchZones = async () => {
    try {
      const response = await zoneApi.getZones();
      setZones(response.data);
    } catch (error) {
      console.error('Error fetching zones:', error);
      Alert.alert('Error', 'Failed to load zones');
    } finally {
      setLoadingZones(false);
    }
  };

  const getCurrentLocation = async () => {
    setGettingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required');
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      
      setFormData({
        ...formData,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });
      
      Alert.alert('Success', 'Location captured successfully');
    } catch (error) {
      console.error('Error getting location:', error);
      Alert.alert('Error', 'Failed to get current location');
    } finally {
      setGettingLocation(false);
    }
  };

  const handleSubmit = () => {
    if (!formData.zone_id) {
      Alert.alert('Error', 'Please select a zone');
      return;
    }
    if (!formData.latitude || !formData.longitude) {
      Alert.alert('Error', 'Please capture your location');
      return;
    }
    onSubmit(formData);
  };

  if (loadingZones) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2E7D32" />
        <Text style={styles.loadingText}>Loading zones...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* Zone Selection */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Zone Information</Text>
        <Divider style={styles.divider} />
        
        <Text style={styles.label}>Select Zone</Text>
        <View style={styles.zoneContainer}>
          {zones.map((zone) => (
            <TouchableOpacity
              key={zone.id}
              style={[
                styles.zoneChip,
                formData.zone_id === zone.id && styles.zoneChipSelected,
              ]}
              onPress={() => setFormData({ ...formData, zone_id: zone.id })}
            >
              <Text
                style={[
                  styles.zoneChipText,
                  formData.zone_id === zone.id && styles.zoneChipTextSelected,
                ]}
              >
                {zone.name}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Location */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Location</Text>
        <Divider style={styles.divider} />
        
        <TouchableOpacity
          style={styles.locationButton}
          onPress={getCurrentLocation}
          disabled={gettingLocation}
        >
          {gettingLocation ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="location-outline" size={24} color="#fff" />
              <Text style={styles.locationButtonText}>Get Current Location</Text>
            </>
          )}
        </TouchableOpacity>

        {formData.latitude && formData.longitude && (
          <View style={styles.locationInfo}>
            <View style={styles.locationRow}>
              <Text style={styles.locationLabel}>Latitude:</Text>
              <Text style={styles.locationValue}>{formData.latitude.toFixed(6)}</Text>
            </View>
            <View style={styles.locationRow}>
              <Text style={styles.locationLabel}>Longitude:</Text>
              <Text style={styles.locationValue}>{formData.longitude.toFixed(6)}</Text>
            </View>
          </View>
        )}
      </View>

      {/* Status */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Status</Text>
        <Divider style={styles.divider} />
        
        <RadioButton.Group
          value={formData.status}
          onValueChange={(value) => setFormData({ ...formData, status: value })}
        >
          <View style={styles.radioGroup}>
            <View style={styles.radioItem}>
              <RadioButton value="clear" color="#4CAF50" />
              <View style={styles.radioLabelContainer}>
                <View style={[styles.statusDot, { backgroundColor: '#4CAF50' }]} />
                <Text style={styles.radioLabel}>Clear</Text>
              </View>
            </View>
            <View style={styles.radioItem}>
              <RadioButton value="needs_attention" color="#FF9800" />
              <View style={styles.radioLabelContainer}>
                <View style={[styles.statusDot, { backgroundColor: '#FF9800' }]} />
                <Text style={styles.radioLabel}>Needs Attention</Text>
              </View>
            </View>
            <View style={styles.radioItem}>
              <RadioButton value="urgent" color="#F44336" />
              <View style={styles.radioLabelContainer}>
                <View style={[styles.statusDot, { backgroundColor: '#F44336' }]} />
                <Text style={styles.radioLabel}>Urgent</Text>
              </View>
            </View>
          </View>
        </RadioButton.Group>
      </View>

      {/* Notes */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Details</Text>
        <Divider style={styles.divider} />
        
        <TextInput
          mode="outlined"
          label="Notes"
          value={formData.notes}
          onChangeText={(text) => setFormData({ ...formData, notes: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
          multiline
          numberOfLines={3}
          placeholder="Enter any observations..."
        />

        <TextInput
          mode="outlined"
          label="Findings"
          value={formData.findings}
          onChangeText={(text) => setFormData({ ...formData, findings: text })}
          style={[styles.input, styles.textArea]}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
          multiline
          numberOfLines={4}
          placeholder="Describe your findings..."
        />
      </View>

      {/* Submit */}
      <Button
        mode="contained"
        onPress={handleSubmit}
        loading={loading}
        disabled={loading}
        style={styles.submitButton}
        contentStyle={styles.submitButtonContent}
      >
        {submitLabel}
      </Button>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  divider: {
    marginVertical: 12,
  },
  label: {
    fontSize: 14,
    color: '#333',
    marginBottom: 8,
    fontWeight: '500',
  },
  zoneContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  zoneChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  zoneChipSelected: {
    backgroundColor: '#E8F5E9',
    borderColor: '#2E7D32',
  },
  zoneChipText: {
    fontSize: 14,
    color: '#666',
  },
  zoneChipTextSelected: {
    color: '#2E7D32',
    fontWeight: '500',
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2E7D32',
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  locationButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  locationInfo: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  locationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  locationLabel: {
    fontSize: 14,
    color: '#666',
  },
  locationValue: {
    fontSize: 14,
    color: '#1a1a1a',
    fontFamily: 'monospace',
  },
  radioGroup: {
    gap: 8,
  },
  radioItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radioLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
  },
  radioLabel: {
    fontSize: 14,
    color: '#333',
    marginLeft: 6,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 4,
  },
  input: {
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  textArea: {
    minHeight: 100,
  },
  submitButton: {
    marginBottom: 40,
    backgroundColor: '#2E7D32',
    borderRadius: 8,
  },
  submitButtonContent: {
    height: 48,
  },
});

export default ZoneCheckInForm;