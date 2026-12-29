import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ViewStyle,
  TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  elevated?: boolean;
  title?: string;
  subtitle?: string;
  leftIcon?: string;
  rightIcon?: string;
  onRightIconPress?: () => void;
  headerStyle?: ViewStyle;
  titleStyle?: TextStyle;
  subtitleStyle?: TextStyle;
}

const Card: React.FC<CardProps> = ({
  children,
  style,
  onPress,
  elevated = true,
  title,
  subtitle,
  leftIcon,
  rightIcon,
  onRightIconPress,
  headerStyle,
  titleStyle,
  subtitleStyle,
}) => {
  const Content = () => (
    <>
      {(title || subtitle || leftIcon || rightIcon) && (
        <View style={[styles.header, headerStyle]}>
          {leftIcon && (
            <View style={styles.leftIcon}>
              <Ionicons name={leftIcon as any} size={24} color="#666" />
            </View>
          )}
          <View style={styles.headerContent}>
            {title && <Text style={[styles.title, titleStyle]}>{title}</Text>}
            {subtitle && <Text style={[styles.subtitle, subtitleStyle]}>{subtitle}</Text>}
          </View>
          {rightIcon && (
            <TouchableOpacity onPress={onRightIconPress} style={styles.rightIcon}>
              <Ionicons name={rightIcon as any} size={24} color="#666" />
            </TouchableOpacity>
          )}
        </View>
      )}
      <View style={styles.body}>{children}</View>
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        style={[
          styles.card,
          elevated && styles.elevated,
          style,
        ]}
        onPress={onPress}
        activeOpacity={0.7}
      >
        <Content />
      </TouchableOpacity>
    );
  }

  return (
    <View
      style={[
        styles.card,
        elevated && styles.elevated,
        style,
      ]}
    >
      <Content />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    overflow: 'hidden',
  },
  elevated: {
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  leftIcon: {
    marginRight: 12,
  },
  headerContent: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  rightIcon: {
    marginLeft: 12,
  },
  body: {
    padding: 16,
  },
});

export default Card;