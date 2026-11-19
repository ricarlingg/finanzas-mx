import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export interface SyncStatusBadgeProps {
  isOnline: boolean;
  pendingCount: number;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({ isOnline, pendingCount }) => {
  return (
    <View style={[styles.container, isOnline ? styles.onlineBorder : styles.offlineBorder]}>
      <View style={[styles.dot, isOnline ? styles.onlineDot : styles.offlineDot]} />
      <Text style={styles.text}>
        {isOnline ? 'En línea' : 'Sin conexión'}
      </Text>
      {pendingCount > 0 && (
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{pendingCount}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#1e293b',
    borderWidth: 1,
  },
  onlineBorder: {
    borderColor: '#10b981',
  },
  offlineBorder: {
    borderColor: '#f59e0b',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  onlineDot: {
    backgroundColor: '#10b981',
  },
  offlineDot: {
    backgroundColor: '#f59e0b',
  },
  text: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
  },
  countBadge: {
    backgroundColor: '#3b82f6',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginLeft: 6,
  },
  countText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
  },
});
