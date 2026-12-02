package com.finanzasmx.cards;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public class CreateCreditCardRequest {

    @NotBlank(message = "El banco emisor es obligatorio")
    private String bank;

    @NotBlank(message = "El nombre de la tarjeta es obligatorio")
    private String name;

    @Pattern(regexp = "^[0-9]{0,4}$", message = "Solo se permiten los últimos 4 dígitos. Prohibido almacenar PAN o CVV")
    private String lastFour = "";

    @NotBlank(message = "El límite de crédito es obligatorio")
    @Pattern(regexp = "^[0-9]+(\\.[0-9]{2})?$", message = "El límite de crédito debe ser un número decimal válido")
    private String creditLimit;

    @NotNull(message = "El día de corte es obligatorio")
    @Min(value = 1, message = "El día de corte debe ser entre 1 y 31")
    @Max(value = 31, message = "El día de corte debe ser entre 1 y 31")
    private Integer cutDay;

    @Pattern(regexp = "^[0-9]+(\\.[0-9]{2})?$", message = "El saldo inicial debe ser un número decimal válido")
    private String initialBalance = "0.00";

    private final Map<String, Object> extraFields = new LinkedHashMap<>();

    public CreateCreditCardRequest() {
    }

    public CreateCreditCardRequest(String bank, String name, String lastFour,
                                   String creditLimit, Integer cutDay, String initialBalance) {
        this.bank = bank;
        this.name = name;
        this.lastFour = lastFour != null ? lastFour : "";
        this.creditLimit = creditLimit;
        this.cutDay = cutDay;
        this.initialBalance = (initialBalance == null || initialBalance.isBlank()) ? "0.00" : initialBalance;
    }

    @JsonAnySetter
    public void addExtraField(String key, Object value) {
        if (key != null) {
            extraFields.put(key, value);
        }
    }

    public String bank() { return bank; }
    public String name() { return name; }
    public String lastFour() { return lastFour; }
    public String creditLimit() { return creditLimit; }
    public Integer cutDay() { return cutDay; }
    public String initialBalance() { return initialBalance; }
    public Map<String, Object> extraFields() { return Collections.unmodifiableMap(extraFields); }

    public void setBank(String bank) { this.bank = bank; }
    public void setName(String name) { this.name = name; }
    public void setLastFour(String lastFour) { this.lastFour = lastFour != null ? lastFour : ""; }
    public void setCreditLimit(String creditLimit) { this.creditLimit = creditLimit; }
    public void setCutDay(Integer cutDay) { this.cutDay = cutDay; }
    public void setInitialBalance(String initialBalance) {
        this.initialBalance = (initialBalance == null || initialBalance.isBlank()) ? "0.00" : initialBalance;
    }
}
