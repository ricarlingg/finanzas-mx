package com.finanzasmx.common;

import org.springframework.http.HttpStatus;

public class IdempotencyConflictException extends BusinessException {

    public IdempotencyConflictException(String message) {
        super(message, HttpStatus.CONFLICT, "FIN_IDEMP_PAYLOAD_MISMATCH");
    }

    public IdempotencyConflictException(String message, String code) {
        super(message, HttpStatus.CONFLICT, code);
    }
}
