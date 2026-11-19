package com.finanzasmx.common;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class MoneyUtils {

    private MoneyUtils() {
    }

    public static final int SCALE = 2;
    public static final RoundingMode ROUNDING_MODE = RoundingMode.HALF_UP;

    public static BigDecimal normalize(BigDecimal value) {
        if (value == null) {
            return BigDecimal.ZERO.setScale(SCALE, ROUNDING_MODE);
        }
        return value.setScale(SCALE, ROUNDING_MODE);
    }

    public static BigDecimal parse(String str) {
        if (str == null || str.isBlank()) {
            throw new BusinessException("El importe monetario no puede ser nulo ni vacío");
        }
        try {
            return new BigDecimal(str.trim()).setScale(SCALE, ROUNDING_MODE);
        } catch (NumberFormatException e) {
            throw new BusinessException("Formato monetario inválido: " + str);
        }
    }

    public static String format(BigDecimal value) {
        if (value == null) {
            return "0.00";
        }
        return value.setScale(SCALE, ROUNDING_MODE).toPlainString();
    }
}
