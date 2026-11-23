package com.quizly.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Base64;

@RestController
@RequestMapping("/api")
public class SettingsController {
    private static final String COVER_KEY = "default_quiz_cover_data_url";
    private static final int MAX_IMAGE_BYTES = 512 * 1024;
    public record CoverSetting(String coverDataUrl) {}
    public record CoverUpdate(@Size(max = 700_000) String coverDataUrl) {}

    private final JdbcTemplate jdbc;

    public SettingsController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/settings/quiz-cover")
    public CoverSetting getQuizCover() {
        String value = jdbc.query("SELECT `value` FROM app_metadata WHERE `key`=?", rs -> rs.next() ? rs.getString(1) : null, COVER_KEY);
        return new CoverSetting(value == null || value.isBlank() ? null : value);
    }

    @PutMapping("/admin/settings/quiz-cover")
    public CoverSetting updateQuizCover(@Valid @RequestBody CoverUpdate request) {
        String value = request.coverDataUrl();
        if (value != null && !value.isBlank()) {
            String prefix = "data:image/jpeg;base64,";
            if (!value.startsWith(prefix)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Envie uma imagem JPG válida.");
            try {
                byte[] image = Base64.getDecoder().decode(value.substring(prefix.length()));
                if (image.length == 0 || image.length > MAX_IMAGE_BYTES || image.length < 3 || image[0] != (byte) 0xff || image[1] != (byte) 0xd8 || image[2] != (byte) 0xff) {
                    throw new IllegalArgumentException();
                }
            } catch (IllegalArgumentException exception) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A imagem deve ser JPG e ter até 512 KB.");
            }
        } else value = "";
        jdbc.update("INSERT INTO app_metadata(`key`,`value`) VALUES(?,?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)", COVER_KEY, value);
        return new CoverSetting(value.isBlank() ? null : value);
    }
}
