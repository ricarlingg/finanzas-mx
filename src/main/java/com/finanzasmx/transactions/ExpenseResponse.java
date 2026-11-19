package com.finanzasmx.transactions;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;

import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record ExpenseResponse(
    String id,
    String clientTxId,
    String status,
    String updatedAccountBalance,
    String updatedCardDebt,
    String updatedAvailableCredit,
    List<String> potentialDuplicates
) {}
