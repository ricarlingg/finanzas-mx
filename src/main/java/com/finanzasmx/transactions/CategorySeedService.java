package com.finanzasmx.transactions;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CategorySeedService {

    private record CategorySeed(String name, String type, String icon, String color) {}

    // 23 categorías reales de referencia (../Expenses/backend/db.py: 14 gasto + 9 ingreso)
    private static final List<CategorySeed> DEFAULT_CATEGORIES = List.of(
        new CategorySeed("Vivienda", "expense", "home", "#3b82f6"),
        new CategorySeed("Alimentación", "expense", "utensils", "#10b981"),
        new CategorySeed("Transporte", "expense", "car", "#f59e0b"),
        new CategorySeed("Salud", "expense", "heart", "#ef4444"),
        new CategorySeed("Educación", "expense", "book", "#8b5cf6"),
        new CategorySeed("Servicios", "expense", "zap", "#06b6d4"),
        new CategorySeed("Entretenimiento", "expense", "film", "#ec4899"),
        new CategorySeed("Compras personales", "expense", "shopping-bag", "#6366f1"),
        new CategorySeed("Mascotas", "expense", "smile", "#14b8a6"),
        new CategorySeed("Viajes", "expense", "compass", "#0ea5e9"),
        new CategorySeed("Suscripciones", "expense", "repeat", "#a855f7"),
        new CategorySeed("Impuestos", "expense", "file-text", "#64748b"),
        new CategorySeed("Seguros", "expense", "shield", "#0d9488"),
        new CategorySeed("Otros", "expense", "more-horizontal", "#94a3b8"),

        new CategorySeed("Sueldo / Nómina", "income", "briefcase", "#10b981"),
        new CategorySeed("Bonos y Comisiones", "income", "award", "#059669"),
        new CategorySeed("Horas Extra", "income", "clock", "#34d399"),
        new CategorySeed("Aguinaldo", "income", "gift", "#f59e0b"),
        new CategorySeed("Reparto de Utilidades (PTU)", "income", "pie-chart", "#3b82f6"),
        new CategorySeed("Trabajos Independientes", "income", "laptop", "#06b6d4"),
        new CategorySeed("Ventas", "income", "trending-up", "#8b5cf6"),
        new CategorySeed("Rentas", "income", "key", "#6366f1"),
        new CategorySeed("Otros Ingresos", "income", "plus-circle", "#64748b")
    );

    private final CategoryRepository categoryRepository;

    @Transactional
    public void seedDefaultCategoriesIfEmpty(String userId) {
        if (!categoryRepository.findAllByUserIdAndDeletedAtIsNull(userId).isEmpty()) {
            return;
        }
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        List<CategoryEntity> entities = new ArrayList<>(DEFAULT_CATEGORIES.size());
        for (CategorySeed seed : DEFAULT_CATEGORIES) {
            entities.add(CategoryEntity.builder()
                .id("cat_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
                .userId(userId)
                .name(seed.name())
                .type(seed.type())
                .icon(seed.icon())
                .color(seed.color())
                .createdAt(now)
                .updatedAt(now)
                .build());
        }
        categoryRepository.saveAll(entities);
    }
}
