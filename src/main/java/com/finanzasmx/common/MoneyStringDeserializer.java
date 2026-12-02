package com.finanzasmx.common;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.regex.Pattern;

public class MoneyStringDeserializer extends JsonDeserializer<BigDecimal> {

    private static final Pattern STRICT_DECIMAL_STRING = Pattern.compile("^-?[0-9]+(\\.[0-9]{1,2})?$");

    @Override
    public BigDecimal deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
        JsonToken token = p.currentToken();
        if (token == JsonToken.VALUE_NULL) {
            return null;
        }
        if (token != JsonToken.VALUE_STRING) {
            throw InvalidFormatException.from(
                p,
                "Los importes monetarios deben enviarse como cadena decimal exacta (ej. \"100.50\"); no se permiten flotantes ni números binarios",
                p.getText(),
                BigDecimal.class
            );
        }

        String raw = p.getValueAsString();
        if (raw == null || raw.isBlank()) {
            throw InvalidFormatException.from(
                p,
                "El importe monetario no puede estar vacío",
                raw,
                BigDecimal.class
            );
        }

        String trimmed = raw.trim();
        if (!STRICT_DECIMAL_STRING.matcher(trimmed).matches()) {
            throw InvalidFormatException.from(
                p,
                "Formato monetario inválido; use cadena decimal con máximo 2 decimales (ej. \"1500.00\")",
                raw,
                BigDecimal.class
            );
        }

        BigDecimal parsed = new BigDecimal(trimmed).setScale(MoneyUtils.SCALE, MoneyUtils.ROUNDING_MODE);
        if (parsed.precision() - parsed.scale() > 12) {
            throw InvalidFormatException.from(
                p,
                "El importe excede el límite permitido NUMERIC(14,2)",
                raw,
                BigDecimal.class
            );
        }
        return parsed;
    }
}
