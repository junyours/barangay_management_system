import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { TextInput, Button, Divider } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import householdApi from '../../api/households';

interface HouseholdFormProps {
  initialData?: any;
  onSubmit: (data: any) => void;
  loading?: boolean;
  submitLabel?: string;
}

const HouseholdForm: React.FC<HouseholdFormProps> = ({
  initialData = {},
  onSubmit,
  loading = false,
  submitLabel = 'Save Household',
}) => {
  const [zones, setZones] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    zone: initialData.zone || '',
    street: initialData.street || '',
    // ✅ Remove subdivision
    // subdivision: initialData.subdivision || '',
    household_number: initialData.household_number || '',
    household_tracking_number: initialData.household_tracking_number || '',
  });

  useEffect(() => {
    fetchZones();
  }, []);

  const fetchZones = async () => {
    try {
      const response = await householdApi.getZones();
      setZones(response.data);
    } catch (error) {
      console.error('Error fetching zones:', error);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Address Information</Text>
        <Divider style={styles.divider} />

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Zone</Text>
          <View style={styles.zoneContainer}>
            {zones.map((zone) => (
              <TouchableOpacity
                key={zone.id}
                style={[
                  styles.zoneChip,
                  formData.zone === zone.id && styles.zoneChipSelected,
                ]}
                onPress={() => setFormData({ ...formData, zone: zone.id })}
              >
                <Text
                  style={[
                    styles.zoneChipText,
                    formData.zone === zone.id && styles.zoneChipTextSelected,
                  ]}
                >
                  {zone.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TextInput
          mode="outlined"
          label="Street"
          value={formData.street}
          onChangeText={(text) => setFormData({ ...formData, street: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        {/* ✅ Remove Subdivision field */}
        {/* <TextInput
          mode="outlined"
          label="Subdivision (Optional)"
          value={formData.subdivision}
          onChangeText={(text) => setFormData({ ...formData, subdivision: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        /> */}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Household Information</Text>
        <Divider style={styles.divider} />

        <TextInput
          mode="outlined"
          label="Household Number"
          value={formData.household_number}
          onChangeText={(text) => setFormData({ ...formData, household_number: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <TextInput
          mode="outlined"
          label="Household Tracking Number"
          value={formData.household_tracking_number}
          onChangeText={(text) => setFormData({ ...formData, household_tracking_number: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />
      </View>

      <Button
        mode="contained"
        onPress={() => onSubmit(formData)}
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
  input: {
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  inputContainer: {
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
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
  submitButton: {
    marginBottom: 40,
    backgroundColor: '#2E7D32',
    borderRadius: 8,
  },
  submitButtonContent: {
    height: 48,
  },
});

export default HouseholdForm;