package com.quizly.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiExceptionHandler {
    public record ErrorResponse(String message) {}

    private static final Logger logger = LoggerFactory.getLogger(ApiExceptionHandler.class);
    private final MeterRegistry metrics;

    public ApiExceptionHandler(MeterRegistry metrics) { this.metrics=metrics; }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ErrorResponse> handleExpected(ResponseStatusException exception) {
        var status = exception.getStatusCode();
        if(status.is5xxServerError()) metrics.counter("backend.exceptions", "kind", "http-status").increment();
        String message = status.is5xxServerError()
            ? "Erro interno. Tente novamente mais tarde."
            : exception.getReason() == null || exception.getReason().isBlank()
                ? "Não foi possível concluir a solicitação."
                : exception.getReason();
        return ResponseEntity.status(status).body(new ErrorResponse(message));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException exception) {
        String message = exception.getBindingResult().getFieldErrors().stream()
            .map(error -> error.getDefaultMessage())
            .filter(value -> value != null && !value.isBlank())
            .findFirst()
            .orElse("Revise os campos enviados.");
        return ResponseEntity.badRequest().body(new ErrorResponse(message));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleMalformedBody(HttpMessageNotReadableException exception) {
        return ResponseEntity.badRequest().body(new ErrorResponse("O corpo da requisição é inválido."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception exception) {
        metrics.counter("backend.exceptions", "kind", exception.getClass().getSimpleName()).increment();
        logger.error("Falha inesperada ao processar requisição", exception);
        return ResponseEntity.internalServerError()
            .body(new ErrorResponse("Erro interno. Tente novamente mais tarde."));
    }
}
