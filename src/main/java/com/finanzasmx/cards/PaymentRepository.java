package com.finanzasmx.cards;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PaymentRepository extends JpaRepository<PaymentEntity, String> {
    List<PaymentEntity> findByUserIdAndCardIdOrderByPaymentDateDesc(String userId, String cardId);
    List<PaymentEntity> findByUserIdOrderByPaymentDateDesc(String userId);
}
