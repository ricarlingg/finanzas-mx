import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, SafeAreaView, TouchableOpacity, Text, TextInput, Alert } from 'react-native';
import { SyncStatusBadge } from './src/components/SyncStatusBadge';
import { DashboardScreen, DashboardData } from './src/screens/DashboardScreen';
import { TransactionFormScreen, AccountOption, CardOption } from './src/screens/TransactionFormScreen';
import { CardsScreen, CardItem } from './src/screens/CardsScreen';
import { BudgetScreen, BudgetItem } from './src/screens/BudgetScreen';
import { PaymentMethod } from './src/types';
import { MobileApiClient } from './src/api/client';
import { resolveApiBaseUrl } from './src/config/env';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { SqliteOfflineStore } = require('./src/storage/sqliteStore');

type Tab = 'dashboard' | 'transaction' | 'cards' | 'budgets';

const EMPTY_DASHBOARD: DashboardData = {
  totalAssets: '0.00',
  totalLiabilities: '0.00',
  netWorth: '0.00',
  totalAvailableCredit: '0.00',
  monthIncome: '0.00',
  monthExpense: '0.00',
  monthNetSavings: '0.00',
  savingsRate: '0.00',
  upcomingMsiAmount: '0.00',
  safeToSpend: '0.00',
};

export default function App() {
  const apiRef = useRef(new MobileApiClient(resolveApiBaseUrl(), 'expo_mobile_app'));
  const storeRef = useRef<any>(null);

  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingQueueCount, setPendingQueueCount] = useState<number>(0);

  const [dashboardData, setDashboardData] = useState<DashboardData>(EMPTY_DASHBOARD);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [cards, setCards] = useState<CardItem[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);

  useEffect(() => {
    const store = SqliteOfflineStore.forExpo('finanzas_mx.db');
    storeRef.current = store;
    store.init().catch(() => {});
  }, []);

  const refreshFromServerOrSqlite = async (uid: string) => {
    const store = storeRef.current;
    try {
      const [dash, accs, crds, bdgs] = await Promise.all([
        apiRef.current.getDashboard() as Promise<any>,
        apiRef.current.getAccounts() as Promise<any[]>,
        apiRef.current.getCards() as Promise<any[]>,
        apiRef.current.getBudgets() as Promise<any[]>,
      ]);
      setIsOnline(true);
      setDashboardData({
        totalAssets: dash.total_assets ?? '0.00',
        totalLiabilities: dash.total_liabilities ?? '0.00',
        netWorth: dash.net_worth ?? '0.00',
        totalAvailableCredit: dash.total_available_credit ?? '0.00',
        monthIncome: dash.month_income ?? '0.00',
        monthExpense: dash.month_expense ?? '0.00',
        monthNetSavings: dash.month_net_savings ?? '0.00',
        savingsRate: dash.savings_rate ?? '0.00',
        upcomingMsiAmount: dash.upcoming_msi_amount ?? '0.00',
        safeToSpend: dash.safe_to_spend ?? '0.00',
      });
      setAccounts(accs.map((a) => ({ id: a.id, name: a.name, currentBalance: a.current_balance })));
      setCards(
        crds.map((c) => ({
          id: c.id,
          name: c.name,
          bank: c.bank,
          lastFour: c.last_four || '',
          creditLimit: c.credit_limit,
          currentBalance: c.current_balance,
          availableCredit: c.available_credit,
          cutDay: c.cut_day,
        }))
      );
      setBudgets(
        bdgs.map((b) => ({
          id: b.id,
          name: b.name,
          categoryName: b.category_name,
          limitAmount: b.limit_amount,
          spentAmount: b.spent_amount,
          remainingAmount: b.remaining_amount,
          percentageSpent: b.percentage_spent,
          alertLevel: b.alert_level,
        }))
      );
      if (store) {
        const pull = await apiRef.current.syncPull();
        await store.savePullSnapshot(uid, pull);
        const pending = await store.getQueue(uid, 'pending');
        setPendingQueueCount(pending.length);
      }
    } catch {
      setIsOnline(false);
      if (store) {
        const localAccs = await store.getAccounts(uid);
        const localCrds = await store.getCards(uid);
        const pending = await store.getQueue(uid, 'pending');
        setAccounts(localAccs.map((a: any) => ({ id: a.id, name: a.name, currentBalance: a.current_balance })));
        setCards(
          localCrds.map((c: any) => ({
            id: c.id,
            name: c.name,
            bank: c.bank,
            lastFour: c.last_four || '',
            creditLimit: c.credit_limit,
            currentBalance: c.current_balance,
            availableCredit: c.available_credit,
            cutDay: c.cut_day,
          }))
        );
        setPendingQueueCount(pending.length);
      }
    }
  };

  const handleLogin = async () => {
    try {
      const res = await apiRef.current.login(email.trim(), password);
      const uid = res.user.id;
      if (storeRef.current) {
        await storeRef.current.switchUser(uid, { forcePurge: false });
      }
      setUserId(uid);
      await refreshFromServerOrSqlite(uid);
    } catch (err: any) {
      Alert.alert('Error de inicio de sesión', err.message || 'Credenciales inválidas');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRef.current.logout();
    } catch {
      // ignore offline logout
    }
    setUserId(null);
    setAccounts([]);
    setCards([]);
    setBudgets([]);
    setDashboardData(EMPTY_DASHBOARD);
  };

  const handleSubmitTransaction = async (txPayload: {
    amount: string;
    description: string;
    merchant: string;
    paymentMethod: PaymentMethod;
    accountId?: string;
    cardId?: string;
  }) => {
    if (!userId || !storeRef.current) return;
    await storeRef.current.createOfflineExpense(userId, {
      account_id: txPayload.accountId,
      card_id: txPayload.cardId,
      amount: txPayload.amount,
      description: txPayload.description,
      merchant: txPayload.merchant,
      payment_method: txPayload.paymentMethod,
      date: new Date().toISOString().slice(0, 10),
    });

    if (isOnline) {
      await storeRef.current.syncWithServer(userId, apiRef.current, 'expo_mobile_app');
    }
    await refreshFromServerOrSqlite(userId);
    setActiveTab('dashboard');
  };

  if (!userId) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <Text style={styles.authTitle}>FinanzasMX Móvil</Text>
        <TextInput style={styles.input} placeholder="Correo" placeholderTextColor="#94a3b8" value={email} onChangeText={setEmail} autoCapitalize="none" />
        <TextInput style={styles.input} placeholder="Contraseña" placeholderTextColor="#94a3b8" value={password} onChangeText={setPassword} secureTextEntry />
        <TouchableOpacity style={styles.primaryBtn} onPress={handleLogin}>
          <Text style={styles.primaryBtnText}>Iniciar Sesión</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <SyncStatusBadge
          isOnline={isOnline}
          pendingCount={pendingQueueCount}
          onSyncPress={() => refreshFromServerOrSqlite(userId)}
        />
        <TouchableOpacity onPress={handleLogout}>
          <Text style={styles.logoutText}>Salir</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {activeTab === 'dashboard' && <DashboardScreen data={dashboardData} />}
        {activeTab === 'transaction' && (
          <TransactionFormScreen
            accounts={accounts}
            cards={cards.map((c): CardOption => ({ id: c.id, name: c.name, creditLimit: c.creditLimit, currentBalance: c.currentBalance, availableCredit: c.availableCredit }))}
            onSubmit={handleSubmitTransaction}
          />
        )}
        {activeTab === 'cards' && <CardsScreen cards={cards} onPayCard={() => setActiveTab('transaction')} />}
        {activeTab === 'budgets' && <BudgetScreen budgets={budgets} />}
      </View>

      <View style={styles.tabBar}>
        {(['dashboard', 'transaction', 'cards', 'budgets'] as Tab[]).map((tab) => (
          <TouchableOpacity key={tab} style={styles.tabBtn} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  authContainer: { flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', padding: 24, gap: 12 },
  authTitle: { color: '#f8fafc', fontSize: 24, fontWeight: '700', marginBottom: 12 },
  input: { backgroundColor: '#1e293b', color: '#f8fafc', padding: 12, borderRadius: 8 },
  primaryBtn: { backgroundColor: '#10b981', padding: 14, borderRadius: 8, alignItems: 'center' },
  primaryBtnText: { color: '#0f172a', fontWeight: '700' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12 },
  logoutText: { color: '#f87171', fontWeight: '600' },
  content: { flex: 1 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#1e293b', paddingVertical: 10 },
  tabBtn: { flex: 1, alignItems: 'center' },
  tabText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  tabTextActive: { color: '#10b981' },
});
