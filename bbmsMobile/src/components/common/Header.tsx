import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';

interface HeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  showMenu?: boolean;
  onMenuPress?: () => void;
  showNotification?: boolean;
  onNotificationPress?: () => void;
  rightComponent?: React.ReactNode;
  transparent?: boolean;
  backgroundColor?: string;
  titleColor?: string;
}

const Header: React.FC<HeaderProps> = ({
  title,
  showBack = false,
  onBack,
  showMenu = false,
  onMenuPress,
  showNotification = true,
  onNotificationPress,
  rightComponent,
  transparent = false,
  backgroundColor = '#fff',
  titleColor = '#1a1a1a',
}) => {
  const { user } = useAuth();

  return (
    <SafeAreaView
      style={[
        styles.safeArea,
        transparent ? styles.transparent : { backgroundColor },
      ]}
    >
      <StatusBar
        barStyle={transparent ? 'light-content' : 'dark-content'}
        backgroundColor={transparent ? 'transparent' : backgroundColor}
        translucent={transparent}
      />
      <View
        style={[
          styles.header,
          transparent ? styles.transparent : { backgroundColor },
        ]}
      >
        <View style={styles.leftContainer}>
          {showBack && (
            <TouchableOpacity onPress={onBack} style={styles.iconButton}>
              <Ionicons
                name="arrow-back"
                size={24}
                color={transparent ? '#fff' : '#333'}
              />
            </TouchableOpacity>
          )}
          {showMenu && (
            <TouchableOpacity onPress={onMenuPress} style={styles.iconButton}>
              <Ionicons
                name="menu"
                size={24}
                color={transparent ? '#fff' : '#333'}
              />
            </TouchableOpacity>
          )}
          <Text style={[styles.title, { color: transparent ? '#fff' : titleColor }]}>
            {title}
          </Text>
        </View>

        <View style={styles.rightContainer}>
          {rightComponent}
          {showNotification && (
            <TouchableOpacity
              onPress={onNotificationPress}
              style={styles.iconButton}
            >
              <Ionicons
                name="notifications-outline"
                size={24}
                color={transparent ? '#fff' : '#333'}
              />
              <View style={styles.notificationDot} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#fff',
  },
  transparent: {
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  leftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    padding: 4,
    marginRight: 8,
    position: 'relative',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
    marginLeft: 8,
  },
  notificationDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F44336',
  },
});

export default Header;