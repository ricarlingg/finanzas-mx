package com.finanzasmx.msi;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MsiPurchaseRepository extends JpaRepository<MsiPurchaseEntity, String> {
    List<MsiPurchaseEntity> findByUserIdOrderByPurchaseDateDesc(String userId);
    List<MsiPurchaseEntity> findByUserIdAndCardIdAndStatus(String userId, String cardId, String status);
    Optional<MsiPurchaseEntity> findByIdAndUserId(String id, String userId);
}
