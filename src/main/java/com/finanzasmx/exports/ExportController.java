package com.finanzasmx.exports;

import com.finanzasmx.auth.UserEntity;
import com.finanzasmx.common.MoneyUtils;
import com.finanzasmx.transactions.TransactionEntity;
import com.finanzasmx.transactions.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping({"/api/v1/exports", "/api/exports"})
@RequiredArgsConstructor
public class ExportController {

    private final TransactionRepository transactionRepository;

    @GetMapping(value = "/transactions.csv", produces = "text/csv; charset=UTF-8")
    public ResponseEntity<byte[]> exportCsv(@AuthenticationPrincipal UserEntity user) {
        List<TransactionEntity> rows = loadSorted(user.getId());
        StringBuilder sb = new StringBuilder();
        sb.append("id,fecha,tipo,metodo_pago,monto,estado,descripcion,comercio\n");
        for (TransactionEntity tx : rows) {
            sb.append(csv(tx.getId())).append(',')
              .append(csv(tx.getDate() != null ? tx.getDate().toString() : "")).append(',')
              .append(csv(tx.getType())).append(',')
              .append(csv(tx.getPaymentMethod())).append(',')
              .append(csv(MoneyUtils.format(tx.getAmount()))).append(',')
              .append(csv(tx.getStatus())).append(',')
              .append(csv(tx.getDescription())).append(',')
              .append(csv(tx.getMerchant())).append('\n');
        }
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"finanzasmx-transacciones.csv\"")
            .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
            .body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }

    @GetMapping(value = "/transactions.xlsx", produces = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    public ResponseEntity<byte[]> exportXlsx(@AuthenticationPrincipal UserEntity user) throws IOException {
        List<TransactionEntity> rows = loadSorted(user.getId());
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Transacciones");
            Row header = sheet.createRow(0);
            String[] cols = {"ID", "Fecha", "Tipo", "Método de Pago", "Monto (MXN)", "Estado", "Descripción", "Comercio"};
            for (int c = 0; c < cols.length; c++) {
                header.createCell(c).setCellValue(cols[c]);
            }
            int idx = 1;
            for (TransactionEntity tx : rows) {
                Row row = sheet.createRow(idx++);
                row.createCell(0).setCellValue(tx.getId());
                row.createCell(1).setCellValue(tx.getDate() != null ? tx.getDate().toString() : "");
                row.createCell(2).setCellValue(tx.getType());
                row.createCell(3).setCellValue(tx.getPaymentMethod());
                row.createCell(4).setCellValue(MoneyUtils.format(tx.getAmount()));
                row.createCell(5).setCellValue(tx.getStatus());
                row.createCell(6).setCellValue(tx.getDescription());
                row.createCell(7).setCellValue(tx.getMerchant() != null ? tx.getMerchant() : "");
            }
            wb.write(out);
            return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"finanzasmx-transacciones.xlsx\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(out.toByteArray());
        }
    }

    private List<TransactionEntity> loadSorted(String userId) {
        return transactionRepository.findAllByUserIdAndDeletedAtIsNull(userId).stream()
            .sorted(Comparator.comparing(TransactionEntity::getDate).reversed())
            .toList();
    }

    private String csv(String val) {
        if (val == null) return "\"\"";
        return "\"" + val.replace("\"", "\"\"") + "\"";
    }
}
