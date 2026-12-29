import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Share,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from 'expo-sharing';

interface QRGeneratorProps {
  data: string;
  size?: number;
  color?: string;
  backgroundColor?: string;
  onDownload?: () => void;
  onShare?: () => void;
}

const QRGenerator: React.FC<QRGeneratorProps> = ({
  data,
  size = 200,
  color = '#1a1a1a',
  backgroundColor = '#fff',
  onDownload,
  onShare,
}) => {
  const [qrRef, setQrRef] = React.useState<any>(null);

  const handleDownload = async () => {
    if (!qrRef) return;

    try {
      const uri = await qrRef.toDataURL();
      const base64 = uri.split(',')[1];
      const fileName = `qr_${Date.now()}.png`;
      const filePath = `${FileSystem.documentDirectory}${fileName}`;

      await FileSystem.writeAsStringAsync(filePath, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(filePath);
      } else {
        Alert.alert('Error', 'Sharing is not available');
      }

      if (onDownload) onDownload();
    } catch (error) {
      console.error('Error downloading QR code:', error);
      Alert.alert('Error', 'Failed to download QR code');
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `QR Code Data: ${data}`,
        title: 'QR Code',
      });
      if (onShare) onShare();
    } catch (error) {
      console.error('Error sharing QR code:', error);
    }
  };

  return (
    <View style={styles.container}>
      <QRCode
        value={data}
        size={size}
        color={color}
        backgroundColor={backgroundColor}
        getRef={(ref) => setQrRef(ref)}
      />
      <View style={styles.actions}>
        <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
          <Ionicons name="share-outline" size={20} color="#666" />
          <Text style={styles.actionText}>Share</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionButton} onPress={handleDownload}>
          <Ionicons name="download-outline" size={20} color="#666" />
          <Text style={styles.actionText}>Download</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    marginTop: 16,
    gap: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    gap: 6,
  },
  actionText: {
    fontSize: 14,
    color: '#666',
  },
});

export default QRGenerator;