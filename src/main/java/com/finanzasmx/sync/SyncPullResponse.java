package com.finanzasmx.sync;

import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.finanzasmx.accounts.AccountResponse;
import com.finanzasmx.cards.CreditCardResponse;
import com.finanzasmx.transactions.CategoryResponse;
import com.finanzasmx.transactions.TransactionResponse;

import java.time.OffsetDateTime;
import java.util.List;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record SyncPullResponse(
    OffsetDateTime serverTimestamp,
    List<AccountResponse> accounts,
    List<CreditCardResponse> cards,
    List<CategoryResponse> categories,
    List<TransactionResponse> transactions,
    List<TombstoneItem> tombstones
) {}
