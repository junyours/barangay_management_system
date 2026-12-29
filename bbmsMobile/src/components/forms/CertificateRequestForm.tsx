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
import residentApi from '../../api/residents';

interface CertificateRequestFormProps {
  onSubmit: (data: any) => void;
  loading?: boolean;
  submitLabel?: string;
  initialData?: any;
}

const CertificateRequestForm: React.FC<CertificateRequestFormProps> = ({
  onSubmit,
  loading = false,
  submitLabel = 'Submit Request',
  initialData = {},
}) => {
  const [certificateTypes, setCertificateTypes] = useState<any[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [formData, setFormData] = useState({
    certification_type_id: initialData.certification_type_id || '',
    purpose: initialData.purpose || '',
    details: initialData.details || '',
    priority: initialData.priority || 'normal',
  });

  useEffect(() => {
    fetchCertificateTypes();
  }, []);

  const fetchCertificateTypes = async () => {
    try {
      const response = await residentApi.getCertificateTypes();
      setCertificateTypes(response.data);
    } catch (error) {
      console.error('Error fetching certificate types:', error);
      Alert.alert('Error', 'Failed to load certificate types');
    } finally {
      setLoadingTypes(false);
    }
  };

  const handleSubmit = () => {
    if (!formData.certification_type_id) {
      Alert.alert('Error', 'Please select a certificate type');
      return;
    }
    if (!formData.purpose) {
      Alert.alert('Error', 'Please enter the purpose');
      return;
    }
    onSubmit(formData);
  };

  if (loadingTypes) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2E7D32" />
        <Text style={styles.loadingText}>Loading certificate types...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* Certificate Type */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Certificate Type</Text>
        <Divider style={styles.divider} />
        
        {certificateTypes.map((type) => (
          <TouchableOpacity
            key={type.id}
            style={[
              styles.typeCard,
              formData.certification_type_id === type.id && styles.typeCardSelected,
            ]}
            onPress={() => setFormData({ ...formData, certification_type_id: type.id })}
          >
            <View style={styles.typeCardContent}>
              <View style={styles.typeInfo}>
                <Text style={styles.typeName}>{type.name}</Text>
                <Text style={styles.typeDescription}>{type.description}</Text>
              </View>
              <View style={styles.typeFee}>
                <Text style={styles.feeAmount}>₱{type.fee.toFixed(2)}</Text>
                {formData.certification_type_id === type.id && (
                  <Ionicons name="checkmark-circle" size={24} color="#2E7D32" />
                )}
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {/* Purpose */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Request Details</Text>
        <Divider style={styles.divider} />
        
        <TextInput
          mode="outlined"
          label="Purpose"
          value={formData.purpose}
          onChangeText={(text) => setFormData({ ...formData, purpose: text })}
          style={styles.input}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
          placeholder="e.g., Employment, School, etc."
        />

        <TextInput
          mode="outlined"
          label="Additional Details"
          value={formData.details}
          onChangeText={(text) => setFormData({ ...formData, details: text })}
          style={[styles.input, styles.textArea]}
          outlineColor="#E0E0E0"
          activeOutlineColor="#2E7D32"
          multiline
          numberOfLines={4}
          placeholder="Any additional information..."
        />
      </View>

      {/* Priority */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Priority</Text>
        <Divider style={styles.divider} />
        
        <RadioButton.Group
          value={formData.priority}
          onValueChange={(value) => setFormData({ ...formData, priority: value })}
        >
          <View style={styles.radioGroup}>
            <View style={styles.radioItem}>
              <RadioButton value="low" color="#4CAF50" />
              <Text style={styles.radioLabel}>Low</Text>
            </View>
            <View style={styles.radioItem}>
              <RadioButton value="normal" color="#2196F3" />
              <Text style={styles.radioLabel}>Normal</Text>
            </View>
            <View style={styles.radioItem}>
              <RadioButton value="high" color="#FF9800" />
              <Text style={styles.radioLabel}>High</Text>
            </View>
            <View style={styles.radioItem}>
              <RadioButton value="urgent" color="#F44336" />
              <Text style={styles.radioLabel}>Urgent</Text>
            </View>
          </View>
        </RadioButton.Group>
      </View>

      {/* Fee Info */}
      {formData.certification_type_id && (
        <View style={styles.feeCard}>
          <View style={styles.feeRow}>
            <View>
              <Text style={styles.feeLabel}>Certificate Fee</Text>
              <Text style={styles.feeNote}>Payable upon claiming</Text>
            </View>
            <Text style={styles.feeTotal}>
              ₱{certificateTypes.find(t => t.id === formData.certification_type_id)?.fee?.toFixed(2) || '0.00'}
            </Text>
          </View>
        </View>
      )}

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
  typeCard: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  typeCardSelected: {
    borderColor: '#2E7D32',
    backgroundColor: '#E8F5E9',
  },
  typeCardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeInfo: {
    flex: 1,
  },
  typeName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1a1a1a',
  },
  typeDescription: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  typeFee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  feeAmount: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2E7D32',
  },
  input: {
    backgroundColor: '#fff',
    marginBottom: 12,
  },
  textArea: {
    minHeight: 100,
  },
  radioGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  radioItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radioLabel: {
    fontSize: 14,
    color: '#333',
  },
  feeCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
  },
  feeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  feeLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  feeNote: {
    fontSize: 12,
    color: '#666',
  },
  feeTotal: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2E7D32',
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

export default CertificateRequestForm;