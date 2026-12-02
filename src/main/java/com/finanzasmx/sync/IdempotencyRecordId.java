package com.finanzasmx.sync;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class IdempotencyRecordId implements Serializable {
    private String userId;
    private String endpoint;
    private UUID idempotencyKey;
}
