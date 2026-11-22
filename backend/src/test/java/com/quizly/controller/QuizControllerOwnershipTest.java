package com.quizly.controller;

import com.quizly.repository.AttemptRepository;
import com.quizly.repository.AuditRepository;
import com.quizly.repository.QuizRepository;
import com.quizly.service.ExperienceService;
import com.quizly.service.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class QuizControllerOwnershipTest {
    @Test
    void rejectsSubmittingAnotherUsersAttemptBeforeLoadingQuizAnswers() {
        QuizRepository quizzes = mock(QuizRepository.class);
        AttemptRepository attempts = mock(AttemptRepository.class);
        AuditRepository audit = mock(AuditRepository.class);
        ExperienceService experience = mock(ExperienceService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        QuizController controller = new QuizController(quizzes, attempts, audit, experience, jdbc);
        when(attempts.find("attempt-1"))
            .thenReturn(new AttemptRepository.AttemptData("attempt-1", "quiz-1", "owner-1", Instant.now(), false));
        var authentication = new UsernamePasswordAuthenticationToken(
            new TokenService.Claims("other-user", "other@example.test", "USER", 0, 0), null, List.of());

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> controller.submit("attempt-1", new QuizController.SubmitRequest(List.of()), authentication));

        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        verify(quizzes, never()).find("quiz-1");
        verify(attempts, never()).finish("attempt-1", 0, 0, List.of());
    }
}
