// components/forms/ResidentForm.tsx

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { TextInput, Button, RadioButton, Divider } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';

interface ResidentFormProps {
  initialData?: any;
  onSubmit: (data: any) => void;
  loading?: boolean;
  submitLabel?: string;
}

const ResidentForm: React.FC<ResidentFormProps> = ({
  initialData = {},
  onSubmit,
  loading = false,
  submitLabel = 'Save Resident',
}) => {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [formData, setFormData] = useState({
    first_name: initialData.first_name || '',
    middle_name: initialData.middle_name || '',
    last_name: initialData.last_name || '',
    suffix: initialData.suffix || '',
    phone_number: initialData.phone_number || '',
    email: initialData.email || '',
    gender: initialData.gender || 'Male',
    citizenship: initialData.citizenship || 'Filipino',
    birth_date: initialData.birth_date
      ? new Date(initialData.birth_date)
      : new Date('1995-01-01'),
    place_of_birth: initialData.place_of_birth || 'Opol, Misamis Oriental',
    civil_status: initialData.civil_status || 'Single',
    voter_status: initialData.voter_status || 'Not Registered',
    occupation: initialData.occupation || '',
    monthly_income: initialData.monthly_income || '',
    education_attainment: initialData.education_attainment || 'N/A',
  });

  const [emailError, setEmailError] = useState('');

  // ✅ Email validation helper
  const isValidEmail = (email: string): boolean => {
    if (!email) return true;
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email.trim());
  };

  const handleEmailChange = (text: string) => {
    setFormData({ ...formData, email: text });
    if (text && !isValidEmail(text)) {
      setEmailError('Please enter a valid email address');
    } else {
      setEmailError('');
    }
  };

  const handleSubmit = () => {
    // ✅ Validate email format if provided
    if (formData.email && !isValidEmail(formData.email)) {
      Alert.alert('Validation Error', 'Please enter a valid email address');
      return;
    }

    const submitData = {
      ...formData,
      email: formData.email ? formData.email.toLowerCase().trim() : null,
      education_attainment: formData.education_attainment || 'N/A',
      place_of_birth: formData.place_of_birth || 'Opol, Misamis Oriental',
      citizenship: formData.citizenship || 'Filipino',
      voter_status: formData.voter_status || 'Not Registered',
      civil_status: formData.civil_status || 'Single',
    };
    onSubmit(submitData);
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Personal Information</Text>
        <Divider style={styles.divider} />

        <TextInput
          mode="outlined"
          label="First Name"
          value={formData.first_name}
          onChangeText={(text) =>
            setFormData({ ...formData, first_name: text })
          }
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <TextInput
          mode="outlined"
          label="Middle Name"
          value={formData.middle_name}
          onChangeText={(text) =>
            setFormData({ ...formData, middle_name: text })
          }
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <TextInput
          mode="outlined"
          label="Last Name"
          value={formData.last_name}
          onChangeText={(text) => setFormData({ ...formData, last_name: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <TextInput
          mode="outlined"
          label="Suffix"
          value={formData.suffix}
          onChangeText={(text) => setFormData({ ...formData, suffix: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <TextInput
          mode="outlined"
          label="Phone Number"
          value={formData.phone_number}
          onChangeText={(text) =>
            setFormData({ ...formData, phone_number: text })
          }
          style={styles.input}
          keyboardType="phone-pad"
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        {/* ✅ EMAIL INPUT */}
        <TextInput
          mode="outlined"
          label="Email (Gmail)"
          value={formData.email}
          onChangeText={handleEmailChange}
          style={styles.input}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          outlineColor={emailError ? '#F44336' : '#E0E0E0'}
          activeOutlineColor="#2E7D32"
          error={!!emailError}
          placeholder="e.g., juandelacruz@gmail.com"
        />
        {emailError ? (
          <Text style={styles.errorText}>{emailError}</Text>
        ) : (
          <Text style={styles.helperText}>
            This email will be used to verify the resident when they create an
            account.
          </Text>
        )}

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Gender</Text>
          <RadioButton.Group
            value={formData.gender}
            onValueChange={(value) =>
              setFormData({ ...formData, gender: value })
            }
          >
            <View style={styles.radioGroup}>
              <View style={styles.radioItem}>
                <RadioButton value="Male" />
                <Text style={styles.radioLabel}>Male</Text>
              </View>
              <View style={styles.radioItem}>
                <RadioButton value="Female" />
                <Text style={styles.radioLabel}>Female</Text>
              </View>
            </View>
          </RadioButton.Group>
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Birth Date</Text>
          <TouchableOpacity
            style={styles.datePickerButton}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={styles.dateText}>
              {formData.birth_date.toLocaleDateString()}
            </Text>
            <Ionicons name="calendar-outline" size={20} color="#666" />
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={formData.birth_date}
              mode="date"
              display="default"
              onChange={(event, selectedDate) => {
                setShowDatePicker(false);
                if (selectedDate) {
                  setFormData({ ...formData, birth_date: selectedDate });
                }
              }}
            />
          )}
        </View>

        <TextInput
          mode="outlined"
          label="Place of Birth"
          value={formData.place_of_birth}
          onChangeText={(text) =>
            setFormData({ ...formData, place_of_birth: text })
          }
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Civil Status</Text>
          <RadioButton.Group
            value={formData.civil_status}
            onValueChange={(value) =>
              setFormData({ ...formData, civil_status: value })
            }
          >
            <View style={styles.radioGroup}>
              {['Single', 'Married', 'Widow', 'Legally Separated'].map(
                (status) => (
                  <View key={status} style={styles.radioItem}>
                    <RadioButton value={status} />
                    <Text style={styles.radioLabel}>{status}</Text>
                  </View>
                ),
              )}
            </View>
          </RadioButton.Group>
        </View>

        <TextInput
          mode="outlined"
          label="Education Attainment"
          value={formData.education_attainment}
          onChangeText={(text) =>
            setFormData({ ...formData, education_attainment: text })
          }
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
          placeholder="e.g., College Graduate"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Additional Information</Text>
        <Divider style={styles.divider} />

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Voter Status</Text>
          <RadioButton.Group
            value={formData.voter_status}
            onValueChange={(value) =>
              setFormData({ ...formData, voter_status: value })
            }
          >
            <View style={styles.radioGroup}>
              {[
                'Registered Local',
                'Registered_Outside',
                'Not Registered',
              ].map((status) => (
                <View key={status} style={styles.radioItem}>
                  <RadioButton value={status} />
                  <Text style={styles.radioLabel}>{status}</Text>
                </View>
              ))}
            </View>
          </RadioButton.Group>
        </View>

        <TextInput
          mode="outlined"
          label="Citizenship"
          value={formData.citizenship}
          onChangeText={(text) =>
            setFormData({ ...formData, citizenship: text })
          }
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

        <TextInput
          mode="outlined"
          label="Occupation"
          value={formData.occupation}
          onChangeText={(text) =>
            setFormData({ ...formData, occupation: text })
          }
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
        />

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
  sectionTitle: { fontSize: 16, fontWeight: '600', color: '#1a1a1a' },
  divider: { marginVertical: 12 },
  input: { backgroundColor: '#fff', marginBottom: 12 },
  inputContainer: { marginBottom: 12 },
  label: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
    fontWeight: '500',
  },
  radioGroup: { flexDirection: 'row', flexWrap: 'wrap' },
  radioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },
  radioLabel: { fontSize: 14, color: '#333' },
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
  submitButton: {
    marginBottom: 40,
    backgroundColor: '#2E7D32',
    borderRadius: 8,
  },
  submitButtonContent: { height: 48 },
  helperText: {
    fontSize: 11,
    color: '#999',
    marginTop: -8,
    marginBottom: 12,
    marginLeft: 4,
    fontStyle: 'italic',
  },
  errorText: {
    color: '#F44336',
    fontSize: 12,
    marginBottom: 12,
    marginTop: -8,
    marginLeft: 4,
  },
});

export default ResidentForm;