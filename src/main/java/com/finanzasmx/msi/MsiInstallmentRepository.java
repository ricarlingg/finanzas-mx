package com.finanzasmx.msi;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MsiInstallmentRepository extends JpaRepository<MsiInstallmentEntity, String> {
    List<MsiInstallmentEntity> findByMsiPurchaseIdOrderByInstallmentNumberAsc(String msiPurchaseId);
    List<MsiInstallmentEntity> findByUserIdAndCardIdAndStatusOrderByEstimatedDateAsc(String userId, String cardId, String status);
    List<MsiInstallmentEntity> findByUserIdAndStatusOrderByEstimatedDateAsc(String userId, String status);
}
