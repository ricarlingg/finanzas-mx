package com.finanzasmx.common;

import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;
import jakarta.persistence.OptimisticLockException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.net.URI;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final String ERROR_TYPE_BASE = "https://api.finanzasmx.com/errors/";

    @ExceptionHandler({NoResourceFoundException.class, NoHandlerFoundException.class})
    public ResponseEntity<ProblemDetail> handleNotFound(Exception ex, HttpServletRequest request) {
        return buildProblem(
            HttpStatus.NOT_FOUND,
            "not-found",
            "Recurso no encontrado",
            "El endpoint o recurso solicitado no existe",
            "FIN_HTTP_404",
            request
        );
    }

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ProblemDetail> handleBusinessException(BusinessException ex, HttpServletRequest request) {
        String slug = ex.getStatus() == HttpStatus.NOT_FOUND ? "not-found"
            : ex.getStatus() == HttpStatus.CONFLICT ? "conflict"
            : ex.getStatus() == HttpStatus.UNAUTHORIZED ? "unauthorized"
            : "business-rule";

        String title = ex.getStatus() == HttpStatus.NOT_FOUND ? "Recurso no encontrado"
            : ex.getStatus() == HttpStatus.CONFLICT ? "Conflicto de operación"
            : ex.getStatus() == HttpStatus.UNAUTHORIZED ? "No autorizado"
            : "Error de negocio o validación";

        return buildProblem(
            ex.getStatus(),
            slug,
            title,
            ex.getMessage(),
            ex.getCode(),
            request
        );
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ProblemDetail> handleAccessDenied(AccessDeniedException ex, HttpServletRequest request) {
        return buildProblem(
            HttpStatus.FORBIDDEN,
            "forbidden",
            "Acceso denegado",
            "No tiene permisos para realizar esta operación",
            "FIN_AUTH_403",
            request
        );
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ProblemDetail> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex,
                                                                  HttpServletRequest request) {
        return buildProblem(
            HttpStatus.METHOD_NOT_ALLOWED,
            "method-not-allowed",
            "Método no permitido",
            "Método HTTP no soportado para este endpoint",
            "FIN_HTTP_405",
            request
        );
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetail> handleValidationException(MethodArgumentNotValidException ex,
                                                                   HttpServletRequest request) {
        ProblemDetail problem = createProblem(
            HttpStatus.BAD_REQUEST,
            "validation",
            "Validación fallida",
            "Error de validación en la petición",
            "FIN_VAL_001",
            request
        );

        Map<String, String> errors = new LinkedHashMap<>();
        List<Map<String, String>> invalidParams = new ArrayList<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            String field = toSnakeCase(error.getField());
            String reason = error.getDefaultMessage();
            errors.put(field, reason);
            invalidParams.add(Map.of("name", field, "reason", reason != null ? reason : "Valor inválido"));
        }
        problem.setProperty("errors", errors);
        problem.setProperty("invalid_params", invalidParams);
        return jsonProblem(HttpStatus.BAD_REQUEST, problem);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ProblemDetail> handleConstraintViolation(ConstraintViolationException ex,
                                                                   HttpServletRequest request) {
        return buildProblem(
            HttpStatus.BAD_REQUEST,
            "validation",
            "Validación fallida",
            "Uno o más parámetros incumplen las restricciones requeridas",
            "FIN_VAL_002",
            request
        );
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ProblemDetail> handleNotReadable(HttpMessageNotReadableException ex,
                                                           HttpServletRequest request) {
        Throwable cause = ex.getCause();
        if (cause instanceof UnrecognizedPropertyException unrecognized) {
            String field = toSnakeCase(unrecognized.getPropertyName());
            String lower = field.toLowerCase();
            if (lower.equals("cvv") || lower.equals("cvc") || lower.equals("nip") || lower.equals("pin")
                || lower.equals("pan") || lower.equals("card_number") || lower.equals("numero_tarjeta")
                || lower.equals("bank_password")) {
                return buildProblem(
                    HttpStatus.BAD_REQUEST,
                    "security-policy",
                    "Campo sensible prohibido",
                    "Por seguridad bancaria (RN-CRD-04) no se permite enviar ni almacenar el campo '" + field + "'",
                    "FIN_SEC_CRD_004",
                    request
                );
            }
            return buildProblem(
                HttpStatus.BAD_REQUEST,
                "validation",
                "Campo no reconocido",
                "El campo '" + field + "' no es reconocido en este contrato",
                "FIN_REQ_UNKNOWN_FIELD",
                request
            );
        }

        if (cause instanceof InvalidFormatException ife) {
            String field = ife.getPath().isEmpty()
                ? "payload"
                : toSnakeCase(ife.getPath().get(ife.getPath().size() - 1).getFieldName());
            String reason = ife.getTargetType() == java.math.BigDecimal.class
                ? ife.getOriginalMessage()
                : "Formato inválido para el campo '" + field + "'";
            return buildProblem(
                HttpStatus.BAD_REQUEST,
                "malformed-json",
                "Formato inválido",
                reason,
                "FIN_REQ_INVALID_FORMAT",
                request
            );
        }

        if (cause instanceof com.fasterxml.jackson.databind.exc.MismatchedInputException mie) {
            String field = mie.getPath().isEmpty()
                ? "payload"
                : toSnakeCase(mie.getPath().get(mie.getPath().size() - 1).getFieldName());
            return buildProblem(
                HttpStatus.BAD_REQUEST,
                "malformed-json",
                "Formato inválido",
                "Tipo de dato inválido para el campo '" + field + "'; los importes deben enviarse como texto decimal exacto",
                "FIN_REQ_INVALID_FORMAT",
                request
            );
        }

        return buildProblem(
            HttpStatus.BAD_REQUEST,
            "malformed-json",
            "JSON malformado",
            "El cuerpo JSON de la petición es inválido o ilegible",
            "FIN_REQ_MALFORMED_JSON",
            request
        );
    }

    @ExceptionHandler({
        MissingRequestHeaderException.class,
        MissingServletRequestParameterException.class,
        MethodArgumentTypeMismatchException.class,
        IllegalArgumentException.class
    })
    public ResponseEntity<ProblemDetail> handleBadRequestParams(Exception ex, HttpServletRequest request) {
        String detail;
        if (ex instanceof MissingRequestHeaderException mrh) {
            detail = "Falta la cabecera obligatoria '" + mrh.getHeaderName() + "'";
        } else if (ex instanceof MissingServletRequestParameterException msp) {
            detail = "Falta el parámetro obligatorio '" + toSnakeCase(msp.getParameterName()) + "'";
        } else if (ex instanceof MethodArgumentTypeMismatchException matm) {
            detail = "Formato inválido para el parámetro '" + toSnakeCase(matm.getName()) + "'";
        } else {
            detail = "Parámetro inválido en la solicitud";
        }

        return buildProblem(
            HttpStatus.BAD_REQUEST,
            "bad-request",
            "Solicitud inválida",
            detail,
            "FIN_REQ_INVALID",
            request
        );
    }

    @ExceptionHandler({
        OptimisticLockingFailureException.class,
        OptimisticLockException.class,
        PessimisticLockingFailureException.class,
        DataIntegrityViolationException.class
    })
    public ResponseEntity<ProblemDetail> handleConcurrencyConflict(Exception ex, HttpServletRequest request) {
        log.warn("Conflicto de concurrencia o integridad en {}: {}", request.getRequestURI(), ex.getClass().getSimpleName());
        return buildProblem(
            HttpStatus.CONFLICT,
            "conflict",
            "Conflicto de concurrencia o integridad",
            "La operación entró en conflicto con otra actualización concurrente o restricción de integridad",
            "FIN_CONFLICT",
            request
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> handleGenericException(Exception ex, HttpServletRequest request) {
        String traceId = UUID.randomUUID().toString();
        log.error("Error inesperado [trace_id={}] en {} {}: {}", traceId, request.getMethod(), request.getRequestURI(), ex.getMessage(), ex);

        ProblemDetail problem = createProblem(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "internal-server-error",
            "Error interno del servidor",
            "Ocurrió un error interno inesperado. Referencia: " + traceId,
            "FIN_INT_500",
            request
        );
        problem.setProperty("trace_id", traceId);
        return jsonProblem(HttpStatus.INTERNAL_SERVER_ERROR, problem);
    }

    private ResponseEntity<ProblemDetail> buildProblem(HttpStatus status, String slug, String title,
                                                       String detail, String code, HttpServletRequest request) {
        return jsonProblem(status, createProblem(status, slug, title, detail, code, request));
    }

    private ProblemDetail createProblem(HttpStatus status, String slug, String title,
                                        String detail, String code, HttpServletRequest request) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setType(URI.create(ERROR_TYPE_BASE + slug));
        if (request != null) {
            problem.setInstance(URI.create(request.getRequestURI()));
        }
        problem.setProperty("code", code);
        problem.setProperty("timestamp", OffsetDateTime.now(ZoneOffset.UTC));
        return problem;
    }

    private ResponseEntity<ProblemDetail> jsonProblem(HttpStatus status, ProblemDetail problem) {
        return ResponseEntity.status(status)
            .contentType(MediaType.APPLICATION_PROBLEM_JSON)
            .body(problem);
    }

    private static String toSnakeCase(String input) {
        if (input == null || input.isBlank()) {
            return "";
        }
        return input
            .replaceAll("([a-z0-9])([A-Z])", "$1_$2")
            .replaceAll("([A-Z])([A-Z][a-z])", "$1_$2")
            .toLowerCase();
    }
}
