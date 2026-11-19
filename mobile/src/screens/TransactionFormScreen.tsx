import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { PaymentMethod } from '../types';

export interface AccountOption {
  id: string;
  name: string;
  currentBalance: string;
}

export interface CardOption {
  id: string;
  name: string;
  creditLimit: string;
  currentBalance: string;
  availableCredit: string;
}

export interface TransactionFormProps {
  accounts: AccountOption[];
  cards: CardOption[];
  onSubmit: (expense: {
    amount: string;
    paymentMethod: PaymentMethod;
    accountId?: string;
    cardId?: string;
    description: string;
    date: string;
  }) => void;
}

export const TransactionFormScreen: React.FC<TransactionFormProps> = ({ accounts, cards, onSubmit }) => {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('debito');
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '');
  const [selectedCardId, setSelectedCardId] = useState(cards[0]?.id || '');

  const selectedCard = cards.find(c => c.id === selectedCardId);
  const selectedAccount = accounts.find(a => a.id === selectedAccountId);

  const handleSubmit = () => {
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert('Error', 'Ingrese un importe válido mayor a cero.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Error', 'Ingrese un concepto o descripción para el gasto.');
      return;
    }

    if (method === 'tarjeta_credito' && selectedCard) {
      const avail = parseFloat(selectedCard.availableCredit);
      const req = parseFloat(amount);
      if (req > avail) {
        Alert.alert('Límite Excedido', `Crédito insuficiente. Disponible: $${selectedCard.availableCredit}`);
        return;
      }
    }

    onSubmit({
      amount,
      paymentMethod: method,
      accountId: method === 'debito' || method === 'efectivo' ? selectedAccountId : undefined,
      cardId: method === 'tarjeta_credito' ? selectedCardId : undefined,
      description,
      date: new Date().toISOString().split('T')[0],
    });

    setAmount('');
    setDescription('');
    Alert.alert('Éxito', 'Gasto registrado de forma optimista local.');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Registrar Gasto (Offline-First)</Text>

      {/* Selector de Método de Pago */}
      <View style={styles.methodRow}>
        <TouchableOpacity
          style={[styles.methodBtn, method === 'debito' && styles.methodBtnActive]}
          onPress={() => setMethod('debito')}
        >
          <Text style={[styles.methodBtnText, method === 'debito' && styles.methodBtnTextActive]}>Débito</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.methodBtn, method === 'tarjeta_credito' && styles.methodBtnActive]}
          onPress={() => setMethod('tarjeta_credito')}
        >
          <Text style={[styles.methodBtnText, method === 'tarjeta_credito' && styles.methodBtnTextActive]}>Crédito</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.methodBtn, method === 'efectivo' && styles.methodBtnActive]}
          onPress={() => setMethod('efectivo')}
        >
          <Text style={[styles.methodBtnText, method === 'efectivo' && styles.methodBtnTextActive]}>Efectivo</Text>
        </TouchableOpacity>
      </View>

      {/* Campo Importe */}
      <Text style={styles.label}>Importe (MXN)</Text>
      <TextInput
        style={styles.input}
        placeholder="0.00"
        placeholderTextColor="#64748b"
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={setAmount}
      />

      {/* Campo Concepto */}
      <Text style={styles.label}>Concepto</Text>
      <TextInput
        style={styles.input}
        placeholder="Ej. Supermercado, Gasolina..."
        placeholderTextColor="#64748b"
        value={description}
        onChangeText={setDescription}
      />

      {/* Información de Saldo / Crédito en Tiempo Real */}
      {method === 'tarjeta_credito' && selectedCard && (
        <View style={styles.balanceInfoCard}>
          <Text style={styles.infoLabel}>Tarjeta: {selectedCard.name}</Text>
          <Text style={styles.infoValue}>Crédito Disponible: ${selectedCard.availableCredit} MXN</Text>
          <Text style={styles.infoSubtext}>Deuda actual: ${selectedCard.currentBalance} / Límite: ${selectedCard.creditLimit}</Text>
        </View>
      )}

      {(method === 'debito' || method === 'efectivo') && selectedAccount && (
        <View style={styles.balanceInfoCard}>
          <Text style={styles.infoLabel}>Cuenta: {selectedAccount.name}</Text>
          <Text style={styles.infoValue}>Saldo Disponible: ${selectedAccount.currentBalance} MXN</Text>
        </View>
      )}

      {/* Botón de Registro */}
      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit}>
        <Text style={styles.submitBtnText}>Guardar Gasto Local</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    padding: 18,
  },
  title: {
    color: '#f8fafc',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 20,
  },
  methodRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  methodBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    marginHorizontal: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  methodBtnActive: {
    backgroundColor: '#2563eb',
    borderColor: '#3b82f6',
  },
  methodBtnText: {
    color: '#94a3b8',
    fontWeight: '600',
    fontSize: 13,
  },
  methodBtnTextActive: {
    color: '#ffffff',
  },
  label: {
    color: '#94a3b8',
    fontSize: 13,
    marginBottom: 6,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    color: '#f8fafc',
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
  },
  balanceInfoCard: {
    backgroundColor: '#1e293b',
    padding: 14,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#38bdf8',
    marginBottom: 20,
  },
  infoLabel: {
    color: '#94a3b8',
    fontSize: 12,
  },
  infoValue: {
    color: '#38bdf8',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  infoSubtext: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2,
  },
  submitBtn: {
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
});
