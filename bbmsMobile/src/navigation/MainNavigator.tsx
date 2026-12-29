import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../context/AuthContext';
import ResidentNavigator from './ResidentNavigator';
import ZoneLeaderNavigator from './ZoneLeaderNavigator';
import BHWNavigator from './BHWNavigator';

const MainNavigator: React.FC = () => {
  const { userRoles, isLoading, checkFirstLogin } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#2E7D32" />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  // Get the primary role
  const primaryRole = userRoles.length > 0 ? userRoles[0] : null;

  console.log('User Roles:', userRoles);
  console.log('Primary Role:', primaryRole);

  // Web-only roles - show message
  const webOnlyRoles = [
    'Super Admin',
    'Barangay Captain',
    'Barangay Secretary',
    'Front Desk Clerk',
    'Barangay Treasurer',
  ];

  if (primaryRole && webOnlyRoles.includes(primaryRole)) {
    return (
      <View style={styles.webOnlyContainer}>
        <View style={styles.webOnlyIcon}>
          <Text style={styles.webOnlyIconText}>💻</Text>
        </View>
        <Text style={styles.webOnlyTitle}>Web Access Only</Text>
        <Text style={styles.webOnlyMessage}>
          This account ({primaryRole}) has web access only.
          {'\n'}Please use the web application.
        </Text>
      </View>
    );
  }

  // Role-based navigation
  switch (primaryRole) {
    case 'Resident':
      return <ResidentNavigator />;
    case 'Zone Leader':
      return <ZoneLeaderNavigator />;
    case 'Barangay Health Worker':
      return <BHWNavigator />;
    default:
      return (
        <View style={styles.noRoleContainer}>
          <Text style={styles.noRoleText}>No role assigned.</Text>
          <Text style={styles.noRoleSubtext}>Please contact administrator.</Text>
        </View>
      );
  }
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  webOnlyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 24,
  },
  webOnlyIcon: {
    marginBottom: 16,
  },
  webOnlyIconText: {
    fontSize: 64,
  },
  webOnlyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  webOnlyMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
  },
  noRoleContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 24,
  },
  noRoleText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1a1a1a',
  },
  noRoleSubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
});

export default MainNavigator;