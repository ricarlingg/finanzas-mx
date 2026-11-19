import React from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';

export interface BudgetItem {
  id: string;
  name: string;
  categoryName: string;
  limitAmount: string;
  spentAmount: string;
  remainingAmount: string;
  percentageSpent: string;
  alertLevel: 'normal' | 'warning_70' | 'warning_90' | 'exceeded';
}

export interface BudgetScreenProps {
  budgets: BudgetItem[];
}

export const BudgetScreen: React.FC<BudgetScreenProps> = ({ budgets }) => {
  const getAlertBadge = (level: BudgetItem['alertLevel']) => {
    switch (level) {
      case 'exceeded':
        return { text: 'EXCEDIDO', bg: '#ef4444', color: '#ffffff' };
      case 'warning_90':
        return { text: 'CRÍTICO (90%)', bg: '#f97316', color: '#ffffff' };
      case 'warning_70':
        return { text: 'PREVENTIVO (70%)', bg: '#f59e0b', color: '#000000' };
      default:
        return { text: 'NORMAL', bg: '#10b981', color: '#ffffff' };
    }
  };

  const renderBudget = ({ item }: { item: BudgetItem }) => {
    const badge = getAlertBadge(item.alertLevel);
    const pct = Math.min(100, Math.round(parseFloat(item.percentageSpent) || 0));

    return (
      <View style={styles.budgetCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.budgetName}>{item.name}</Text>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.color }]}>{badge.text}</Text>
          </View>
        </View>

        <Text style={styles.categorySubtext}>Categoría: {item.categoryName}</Text>

        <View style={styles.amountRow}>
          <Text style={styles.spentText}>${item.spentAmount}</Text>
          <Text style={styles.limitText}>de ${item.limitAmount} MXN</Text>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: `${pct}%`, backgroundColor: badge.bg }]} />
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.footerText}>{pct}% ejercido</Text>
          <Text style={styles.footerText}>Restante: ${item.remainingAmount}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.screenTitle}>Presupuestos del Mes</Text>
      <FlatList
        data={budgets}
        keyExtractor={(item) => item.id}
        renderItem={renderBudget}
        contentContainerStyle={{ paddingBottom: 20 }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    padding: 16,
  },
  screenTitle: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 16,
  },
  budgetCard: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetName: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  categorySubtext: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 2,
    marginBottom: 10,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  spentText: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: '800',
    marginRight: 6,
  },
  limitText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#334155',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBar: {
    height: '100%',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    color: '#94a3b8',
    fontSize: 12,
  },
});
