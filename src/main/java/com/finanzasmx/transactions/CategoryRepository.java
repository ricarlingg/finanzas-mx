package com.finanzasmx.transactions;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface CategoryRepository extends JpaRepository<CategoryEntity, String> {

    List<CategoryEntity> findAllByUserId(String userId);

    List<CategoryEntity> findAllByUserIdAndDeletedAtIsNull(String userId);

    List<CategoryEntity> findByUserIdAndUpdatedAtGreaterThanEqualAndDeletedAtIsNull(String userId, OffsetDateTime since);

    List<CategoryEntity> findByUserIdAndDeletedAtGreaterThanEqual(String userId, OffsetDateTime since);

    List<CategoryEntity> findAllByUserIdAndType(String userId, String type);

    Optional<CategoryEntity> findByIdAndUserId(String id, String userId);
}
