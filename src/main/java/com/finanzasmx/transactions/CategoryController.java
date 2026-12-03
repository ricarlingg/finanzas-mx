package com.finanzasmx.transactions;

import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.common.ResourceNotFoundException;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping({"/api/v1/categories", "/api/categories"})
@RequiredArgsConstructor
public class CategoryController {

    private final CategoryRepository categoryRepository;

    @GetMapping
    public ResponseEntity<List<CategoryResponse>> listCategories(
        @AuthenticationPrincipal UserEntity user,
        @RequestParam(name = "type", required = false) String type
    ) {
        List<CategoryEntity> entities = categoryRepository.findAllByUserIdAndDeletedAtIsNull(user.getId());
        if (type != null && !type.isBlank()) {
            entities = entities.stream().filter(c -> type.equalsIgnoreCase(c.getType())).toList();
        }
        return ResponseEntity.ok(entities.stream().map(CategoryResponse::fromEntity).toList());
    }

    @PostMapping
    public ResponseEntity<CategoryResponse> createCategory(
        @AuthenticationPrincipal UserEntity user,
        @Valid @RequestBody CreateCategoryRequest request
    ) {
        CategoryEntity entity = CategoryEntity.builder()
            .id("cat_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20))
            .userId(user.getId())
            .name(request.name().trim())
            .type(request.type().toLowerCase())
            .icon(request.icon() != null && !request.icon().isBlank() ? request.icon().trim() : "tag")
            .color(request.color() != null && !request.color().isBlank() ? request.color().trim() : "#10b981")
            .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
            .build();
        categoryRepository.save(entity);
        return ResponseEntity.status(HttpStatus.CREATED).body(CategoryResponse.fromEntity(entity));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCategory(
        @AuthenticationPrincipal UserEntity user,
        @PathVariable String id
    ) {
        CategoryEntity entity = categoryRepository.findByIdAndUserId(id, user.getId())
            .filter(c -> c.getDeletedAt() == null)
            .orElseThrow(() -> new ResourceNotFoundException("Categoría no encontrada: " + id));
        entity.setDeletedAt(OffsetDateTime.now(ZoneOffset.UTC));
        categoryRepository.save(entity);
        return ResponseEntity.noContent().build();
    }
}
