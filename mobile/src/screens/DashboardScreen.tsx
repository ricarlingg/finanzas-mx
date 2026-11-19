import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';

export interface DashboardData {
  totalAssets: string;
  totalLiabilities: string;
  netWorth: string;
  totalAvailableCredit: string;
  monthIncome: string;
  monthExpense: string;
  monthNetSavings: string;
  savingsRate: string;
  upcomingMsiAmount: string;
  safeToSpend: string;
}

export interface DashboardScreenProps {
  data: DashboardData;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({ data }) => {
  return (
    <ScrollView style={styles.container}>
      {/* Banner Destacado: Safe to Spend (RN-08) */}
      <View style={styles.safeToSpendCard}>
        <Text style={styles.safeToSpendLabel}>Capacidad de Gasto Seguro (Safe to Spend)</Text>
        <Text style={styles.safeToSpendValue}>${data.safeToSpend} MXN</Text>
        <Text style={styles.safeToSpendSubtext}>
          Activos disponibles tras reservar ${data.upcomingMsiAmount} para cuotas MSI del mes
        </Text>
      </View>

      {/* Tarjeta de Patrimonio Neto (Activos - Pasivos) */}
      <View style={styles.card}>
        <Text style={styles.cardHeader}>Patrimonio Neto</Text>
        <Text style={[styles.kpiBig, { color: '#10b981' }]}>${data.netWorth} MXN</Text>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.labelMuted}>Activos Totales</Text>
            <Text style={styles.valuePositive}>+${data.totalAssets}</Text>
          </View>
          <View>
            <Text style={styles.labelMuted}>Pasivos (Deuda Tarjetas)</Text>
            <Text style={styles.valueNegative}>-${data.totalLiabilities}</Text>
          </View>
        </View>
      </View>

      {/* Línea de Crédito Disponible (Aislada de Patrimonio) */}
      <View style={styles.card}>
        <Text style={styles.cardHeader}>Crédito Disponible Total</Text>
        <Text style={[styles.kpiBig, { color: '#38bdf8' }]}>${data.totalAvailableCredit} MXN</Text>
        <Text style={styles.labelMuted}>
          Capacidad de financiamiento en tarjetas bancarias (no suma a activos)
        </Text>
      </View>

      {/* Flujo de Caja Mensual */}
      <View style={styles.card}>
        <Text style={styles.cardHeader}>Flujo de Caja del Mes</Text>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.labelMuted}>Ingresos</Text>
            <Text style={styles.valuePositive}>+${data.monthIncome}</Text>
          </View>
          <View>
            <Text style={styles.labelMuted}>Gastos</Text>
            <Text style={styles.valueNegative}>-${data.monthExpense}</Text>
          </View>
          <View>
            <Text style={styles.labelMuted}>Ahorro Neto</Text>
            <Text style={styles.valueAccent}>${data.monthNetSavings} ({data.savingsRate}%)</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    padding: 16,
  },
  safeToSpendCard: {
    backgroundColor: '#1e3a8a',
    padding: 20,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  safeToSpendLabel: {
    color: '#93c5fd',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  safeToSpendValue: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: '800',
    marginVertical: 6,
  },
  safeToSpendSubtext: {
    color: '#bfdbfe',
    fontSize: 12,
  },
  card: {
    backgroundColor: '#1e293b',
    padding: 18,
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardHeader: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  kpiBig: {
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  labelMuted: {
    color: '#64748b',
    fontSize: 12,
  },
  valuePositive: {
    color: '#34d399',
    fontSize: 16,
    fontWeight: '700',
  },
  valueNegative: {
    color: '#f87171',
    fontSize: 16,
    fontWeight: '700',
  },
  valueAccent: {
    color: '#a78bfa',
    fontSize: 16,
    fontWeight: '700',
  },
});
