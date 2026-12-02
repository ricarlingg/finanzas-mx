package com.finanzasmx.sync;

import com.finanzasmx.auth.UserEntity;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;

@RestController
@RequestMapping({"/api/v1/sync", "/api/sync"})
@RequiredArgsConstructor
public class SyncController {

    private final SyncService syncService;

    @PostMapping("/batch")
    public ResponseEntity<SyncBatchResponse> processBatch(
        @AuthenticationPrincipal UserEntity user,
        @Valid @RequestBody SyncBatchRequest request
    ) {
        SyncBatchResponse response = syncService.processBatch(user.getId(), request);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/pull")
    public ResponseEntity<SyncPullResponse> pull(
        @AuthenticationPrincipal UserEntity user,
        @RequestParam(name = "since_timestamp", required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime sinceTimestamp
    ) {
        SyncPullResponse response = syncService.pullChanges(user.getId(), sinceTimestamp);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/status")
    public ResponseEntity<java.util.Map<String, Object>> status(@AuthenticationPrincipal UserEntity user) {
        return ResponseEntity.ok(syncService.getSyncStatus(user.getId()));
    }
}
