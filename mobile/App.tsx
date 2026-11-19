import React, { useState } from 'react';
import { View, StyleSheet, SafeAreaView, TouchableOpacity, Text } from 'react-native';
import { SyncStatusBadge } from './src/components/SyncStatusBadge';
import { DashboardScreen, DashboardData } from './src/screens/DashboardScreen';
import { TransactionFormScreen, AccountOption, CardOption } from './src/screens/TransactionFormScreen';
import { CardsScreen, CardItem } from './src/screens/CardsScreen';
import { BudgetScreen, BudgetItem } from './src/screens/BudgetScreen';
import { PaymentMethod } from './src/types';

type Tab = 'dashboard' | 'transaction' | 'cards' | 'budgets';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);

  // Datos mock / estado reactivo inicial
  const [dashboardData, setDashboardData] = useState<DashboardData>({
    totalAssets: '30000.00',
    totalLiabilities: '12000.00',
    netWorth: '18000.00',
    totalAvailableCredit: '38000.00',
    monthIncome: '25000.00',
    monthExpense: '14200.00',
    monthNetSavings: '10800.00',
    savingsRate: '43.20',
    upcomingMsiAmount: '2500.00',
    safeToSpend: '27500.00',
  });

  const [accounts, setAccounts] = useState<AccountOption[]>([
    { id: 'acc_bbva', name: 'BBVA Nómina', currentBalance: '25000.00' },
    { id: 'acc_efectivo', name: 'Efectivo Cartera', currentBalance: '5000.00' },
  ]);

  const [cards, setCards] = useState<CardItem[]>([
    {
      id: 'crd_plat',
      name: 'BBVA Platinum',
      bank: 'BBVA',
      lastFour: '4589',
      creditLimit: '50000.00',
      currentBalance: '12000.00',
      availableCredit: '38000.00',
      cutDay: 10,
    },
  ]);

  const [budgets, setBudgets] = useState<BudgetItem[]>([
    {
      id: 'bdg_1',
      name: 'Alimentación',
      categoryName: 'Supermercado y Despensa',
      limitAmount: '6000.00',
      spentAmount: '4500.00',
      remainingAmount: '1500.00',
      percentageSpent: '75.00',
      alertLevel: 'warning_70',
    },
    {
      id: 'bdg_2',
      name: 'Transporte y Gasolina',
      categoryName: 'Transporte',
      limitAmount: '2000.00',
      spentAmount: '1900.00',
      remainingAmount: '100.00',
      percentageSpent: '95.00',
      alertLevel: 'warning_90',
    },
  ]);

  const handleTransactionSubmit = (expense: {
    amount: string;
    paymentMethod: PaymentMethod;
    accountId?: string;
    cardId?: string;
    description: string;
    date: string;
  }) => {
    // Incrementa la cola de sincronización si se captura offline
    setPendingQueueCount(prev => prev + 1);
  };

  const handlePayCard = (cardId: string) => {
    // Acción de pago de tarjeta
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header Global con Indicador de Sincronización */}
      <View style={styles.header}>
        <Text style={styles.brandTitle}>Finanzas MX</Text>
        <SyncStatusBadge isOnline={isOnline} pendingCount={pendingQueueCount} />
      </View>

      {/* Contenido de Pantalla Activa */}
      <View style={styles.content}>
        {activeTab === 'dashboard' && <DashboardScreen data={dashboardData} />}
        {activeTab === 'transaction' && (
          <TransactionFormScreen
            accounts={accounts}
            cards={cards}
            onSubmit={handleTransactionSubmit}
          />
        )}
        {activeTab === 'cards' && <CardsScreen cards={cards} onPayCard={handlePayCard} />}
        {activeTab === 'budgets' && <BudgetScreen budgets={budgets} />}
      </View>

      {/* Barra de Navegación Inferior */}
      <View style={styles.tabBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('dashboard')}>
          <Text style={[styles.tabLabel, activeTab === 'dashboard' && styles.tabLabelActive]}>Tablero</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('transaction')}>
          <Text style={[styles.tabLabel, activeTab === 'transaction' && styles.tabLabelActive]}>+ Gasto</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('cards')}>
          <Text style={[styles.tabLabel, activeTab === 'cards' && styles.tabLabelActive]}>Tarjetas</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('budgets')}>
          <Text style={[styles.tabLabel, activeTab === 'budgets' && styles.tabLabelActive]}>Presupuestos</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0f172a',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  brandTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0f172a',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingVertical: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
  },
  tabLabel: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#38bdf8',
    fontWeight: '700',
  },
});
