import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { TextInput, Button, RadioButton, Divider, Checkbox } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import householdApi from '../../api/households';
import DataCacheService from '../../services/DataCacheService';

interface CensusFormProps {
  householdId?: number;
  onSubmit: (data: any) => void;
  loading?: boolean;
  submitLabel?: string;
}

const CensusForm: React.FC<CensusFormProps> = ({
  householdId,
  onSubmit,
  loading = false,
  submitLabel = 'Save Census Record',
}) => {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [formData, setFormData] = useState({
    census_year: new Date().getFullYear(),
    census_date: new Date(),
    monthly_income: '',
    toilet_type: 'None',
    water_source: 'Unknown',
    garbage_disposal: 'None',
    tenure_status: 'Owned',
    couple_practices_family_planning: false,
    uses_iodized_salt: 'Unknown',
    OSY_count: 0,
    ISY_count: 0,
    type_of_dwelling_unit: 'Unknown',
    food_production_type_ids: [] as number[],
  });

  const [foodTypes, setFoodTypes] = useState<any[]>([]);

  // ✅ Cache-first: paint food types from AsyncStorage, then refresh.
  useEffect(() => {
    (async () => {
      const cached = await DataCacheService.read<any[]>('foodProductionTypes');
      if (cached && Array.isArray(cached)) {
        setFoodTypes(cached);
      }
      fetchFoodTypes();
    })();
  }, []);

  const fetchFoodTypes = async () => {
    try {
      const response = await householdApi.getFoodProductionTypes();
      const list = Array.isArray(response) ? response : response?.data || [];
      setFoodTypes(list);

      // ✅ Cache for offline use
      DataCacheService.write('foodProductionTypes', list).catch(() => { });
    } catch (error) {
      console.error('Error fetching food types:', error);
    }
  };

  const handleSubmit = () => {
    if (!formData.census_year || !formData.census_date) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }
    onSubmit({ ...formData, household_id: householdId });
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Census Information</Text>
        <Divider style={styles.divider} />

        <TextInput
          mode="outlined"
          label="Census Year"
          value={String(formData.census_year)}
          onChangeText={(text) =>
            setFormData({ ...formData, census_year: Number(text) })
          }
          style={styles.input}
          keyboardType="numeric"
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Census Date</Text>
          <TouchableOpacity
            style={styles.datePickerButton}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={styles.dateText}>
              {formData.census_date.toLocaleDateString()}
            </Text>
            <Ionicons name="calendar-outline" size={20} color="#666" />
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={formData.census_date}
              mode="date"
              display="default"
              onChange={(event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) {
                  setFormData({ ...formData, census_date: selectedDate });
                }
              }}
            />
          )}
        </View>

        <TextInput
          mode="outlined"
          label="Monthly Income"
          value={formData.monthly_income}
          onChangeText={(text) =>
            setFormData({ ...formData, monthly_income: text })
          }
          style={styles.input}
          keyboardType="numeric"
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Environment Information</Text>
        <Divider style={styles.divider} />

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Toilet Type</Text>
          <View style={styles.optionsContainer}>
            {['None', 'Water-sealed', 'Pit Latrine'].map((option) => (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  formData.toilet_type === option && styles.optionChipSelected,
                ]}
                onPress={() => setFormData({ ...formData, toilet_type: option })}
              >
                <Text
                  style={[
                    styles.optionText,
                    formData.toilet_type === option && styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Water Source</Text>
          <View style={styles.optionsContainer}>
            {['Unknown', 'Level 1', 'Level 2', 'Level 3'].map((option) => (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  formData.water_source === option && styles.optionChipSelected,
                ]}
                onPress={() => setFormData({ ...formData, water_source: option })}
              >
                <Text
                  style={[
                    styles.optionText,
                    formData.water_source === option && styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Garbage Disposal</Text>
          <View style={styles.optionsContainer}>
            {['None', 'Collected', 'Burning', 'Composting', 'Dumping'].map((option) => (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  formData.garbage_disposal === option && styles.optionChipSelected,
                ]}
                onPress={() =>
                  setFormData({ ...formData, garbage_disposal: option })
                }
              >
                <Text
                  style={[
                    styles.optionText,
                    formData.garbage_disposal === option &&
                    styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Tenure Status</Text>
          <View style={styles.optionsContainer}>
            {['Owned', 'Rent Free Without Consent', 'Informal Settler'].map(
              (option) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.optionChip,
                    formData.tenure_status === option && styles.optionChipSelected,
                  ]}
                  onPress={() =>
                    setFormData({ ...formData, tenure_status: option })
                  }
                >
                  <Text
                    style={[
                      styles.optionText,
                      formData.tenure_status === option &&
                      styles.optionTextSelected,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              ),
            )}
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Additional Information</Text>
        <Divider style={styles.divider} />

        <View style={styles.booleanContainer}>
          <Text style={styles.label}>Couple Practices Family Planning</Text>
          <View style={styles.booleanOptions}>
            <TouchableOpacity
              style={[
                styles.booleanOption,
                formData.couple_practices_family_planning === true &&
                styles.booleanOptionSelected,
              ]}
              onPress={() =>
                setFormData({
                  ...formData,
                  couple_practices_family_planning: true,
                })
              }
            >
              <Ionicons
                name={
                  formData.couple_practices_family_planning === true
                    ? 'checkmark-circle'
                    : 'circle-outline'
                }
                size={24}
                color={
                  formData.couple_practices_family_planning === true
                    ? '#4CAF50'
                    : '#999'
                }
              />
              <Text style={styles.booleanOptionText}>Yes</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.booleanOption,
                formData.couple_practices_family_planning === false &&
                styles.booleanOptionSelected,
              ]}
              onPress={() =>
                setFormData({
                  ...formData,
                  couple_practices_family_planning: false,
                })
              }
            >
              <Ionicons
                name={
                  formData.couple_practices_family_planning === false
                    ? 'checkmark-circle'
                    : 'circle-outline'
                }
                size={24}
                color={
                  formData.couple_practices_family_planning === false
                    ? '#F44336'
                    : '#999'
                }
              />
              <Text style={styles.booleanOptionText}>No</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Uses Iodized Salt</Text>
          <View style={styles.optionsContainer}>
            {['Yes', 'No', 'Unknown'].map((option) => (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  formData.uses_iodized_salt === option && styles.optionChipSelected,
                ]}
                onPress={() =>
                  setFormData({ ...formData, uses_iodized_salt: option })
                }
              >
                <Text
                  style={[
                    styles.optionText,
                    formData.uses_iodized_salt === option &&
                    styles.optionTextSelected,
                  ]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.row}>
          <View style={[styles.halfWidth, { marginRight: 8 }]}>
            <TextInput
              mode="outlined"
              label="OSY Count"
              value={String(formData.OSY_count)}
              onChangeText={(text) =>
                setFormData({ ...formData, OSY_count: Number(text) || 0 })
              }
              style={styles.input}
              keyboardType="numeric"
              outlineColor="#E0E0E0"
              activeOutlineColor="#2E7D32"
            />
          </View>
          <View style={styles.halfWidth}>
            <TextInput
              mode="outlined"
              label="ISY Count"
              value={String(formData.ISY_count)}
              onChangeText={(text) =>
                setFormData({ ...formData, ISY_count: Number(text) || 0 })
              }
              style={styles.input}
              keyboardType="numeric"
              outlineColor="#E0E0E0"
              activeOutlineColor="#2E7D32"
            />
          </View>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Type of Dwelling Unit</Text>
          <View style={styles.optionsContainer}>
            {['Unknown', 'Concrete', 'Semi-Concrete', 'Wood', 'Light Materials'].map(
              (option) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.optionChip,
                    formData.type_of_dwelling_unit === option &&
                    styles.optionChipSelected,
                  ]}
                  onPress={() =>
                    setFormData({ ...formData, type_of_dwelling_unit: option })
                  }
                >
                  <Text
                    style={[
                      styles.optionText,
                      formData.type_of_dwelling_unit === option &&
                      styles.optionTextSelected,
                    ]}
                  >
                    {option}
                  </Text>
                </TouchableOpacity>
              ),
            )}
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Food Production</Text>
        <Divider style={styles.divider} />

        {foodTypes.map((type) => (
          <View key={type.id} style={styles.checkboxItem}>
            <Checkbox
              status={
                formData.food_production_type_ids.includes(type.id)
                  ? 'checked'
                  : 'unchecked'
              }
              onPress={() => {
                const current = [...formData.food_production_type_ids];
                if (current.includes(type.id)) {
                  setFormData({
                    ...formData,
                    food_production_type_ids: current.filter(
                      (id) => id !== type.id,
                    ),
                  });
                } else {
                  setFormData({
                    ...formData,
                    food_production_type_ids: [...current, type.id],
                  });
                }
              }}
              color="#2E7D32"
            />
            <Text style={styles.checkboxLabel}>{type.name}</Text>
          </View>
        ))}
      </View>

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
  container: { flex: 1 },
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
  divider: { marginVertical: 12 },
  input: { backgroundColor: '#fff', marginBottom: 12 },
  inputContainer: { marginBottom: 12 },
  label: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
    fontWeight: '500',
  },
  row: { flexDirection: 'row' },
  halfWidth: { flex: 1 },
  datePickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 4,
    padding: 12,
    backgroundColor: '#fff',
  },
  dateText: { fontSize: 14, color: '#333' },
  optionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  optionChipSelected: {
    backgroundColor: '#E8F5E9',
    borderColor: '#2E7D32',
  },
  optionText: { fontSize: 14, color: '#666' },
  optionTextSelected: { color: '#2E7D32', fontWeight: '500' },
  booleanContainer: { marginBottom: 12 },
  booleanOptions: { flexDirection: 'row', gap: 16 },
  booleanOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  booleanOptionSelected: {
    borderColor: '#2E7D32',
    backgroundColor: '#E8F5E9',
  },
  booleanOptionText: { fontSize: 14, color: '#333' },
  checkboxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  checkboxLabel: { fontSize: 14, color: '#333', marginLeft: 8 },
  submitButton: {
    marginBottom: 40,
    backgroundColor: '#2E7D32',
    borderRadius: 8,
  },
  submitButtonContent: { height: 48 },
});

export default CensusForm;