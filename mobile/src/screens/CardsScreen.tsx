import React from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';

export interface CardItem {
  id: string;
  name: string;
  bank: string;
  lastFour: string;
  creditLimit: string;
  currentBalance: string;
  availableCredit: string;
  cutDay: number;
}

export interface CardsScreenProps {
  cards: CardItem[];
  onPayCard: (cardId: string) => void;
}

export const CardsScreen: React.FC<CardsScreenProps> = ({ cards, onPayCard }) => {
  const renderCard = ({ item }: { item: CardItem }) => {
    const limit = parseFloat(item.creditLimit) || 1;
    const debt = parseFloat(item.currentBalance) || 0;
    const usagePercent = Math.min(100, Math.round((debt / limit) * 100));

    return (
      <View style={styles.cardContainer}>
        <View style={styles.headerRow}>
          <Text style={styles.bankName}>{item.bank.toUpperCase()}</Text>
          <Text style={styles.lastFour}>•••• {item.lastFour || '0000'}</Text>
        </View>

        <Text style={styles.cardName}>{item.name}</Text>

        <View style={styles.balanceSection}>
          <View>
            <Text style={styles.labelMuted}>Deuda Actual</Text>
            <Text style={styles.debtValue}>${item.currentBalance} MXN</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.labelMuted}>Crédito Disponible</Text>
            <Text style={styles.availValue}>${item.availableCredit} MXN</Text>
          </View>
        </View>

        {/* Barra de Utilización de Línea */}
        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: `${usagePercent}%` }]} />
        </View>
        <Text style={styles.usageText}>{usagePercent}% del límite utilizado (Límite: ${item.creditLimit})</Text>

        <View style={styles.footerRow}>
          <Text style={styles.cutDayText}>Día de corte: {item.cutDay} de cada mes</Text>
          <TouchableOpacity style={styles.payBtn} onPress={() => onPayCard(item.id)}>
            <Text style={styles.payBtnText}>Pagar Tarjeta</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.screenTitle}>Tarjetas de Crédito</Text>
      <FlatList
        data={cards}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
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
  cardContainer: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  bankName: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  lastFour: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  cardName: {
    color: '#f8fafc',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  balanceSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  labelMuted: {
    color: '#64748b',
    fontSize: 11,
  },
  debtValue: {
    color: '#f87171',
    fontSize: 16,
    fontWeight: '700',
  },
  availValue: {
    color: '#38bdf8',
    fontSize: 16,
    fontWeight: '700',
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#334155',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#f59e0b',
  },
  usageText: {
    color: '#64748b',
    fontSize: 11,
    marginBottom: 14,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 12,
  },
  cutDayText: {
    color: '#94a3b8',
    fontSize: 12,
  },
  payBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  payBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
});
