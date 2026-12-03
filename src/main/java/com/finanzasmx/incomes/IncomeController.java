package com.finanzasmx.incomes;

import com.finanzasmx.auth.UserEntity;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping({"/api/v1/incomes", "/api/incomes"})
@RequiredArgsConstructor
public class IncomeController {

    private final IncomeService incomeService;

    @GetMapping
    public ResponseEntity<List<IncomeRuleResponse>> listRules(@AuthenticationPrincipal UserEntity user) {
        return ResponseEntity.ok(incomeService.listRules(user.getId()));
    }

    @PostMapping
    public ResponseEntity<IncomeRuleResponse> createRule(
        @AuthenticationPrincipal UserEntity user,
        @Valid @RequestBody CreateIncomeRuleRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(incomeService.createIncomeRule(user.getId(), request));
    }
}
