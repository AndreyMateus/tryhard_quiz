package com.quizly.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.quizly.repository.ReelRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ReelServiceTest {
    @Test
    void nextQuestionPayloadDoesNotExposeTheExplanation() throws Exception {
        ReelRepository repository = mock(ReelRepository.class);
        ExperienceService experience = mock(ExperienceService.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ReelService service = new ReelService(repository, experience, jdbc);
        ReelRepository.Session initial = session(null, null);
        ReelRepository.Session withCurrentQuestion = session("question-1", "question-1");
        ReelRepository.Question question = new ReelRepository.Question(
            "question-1", "quiz-1", "Quiz de teste", "Ciência", "Fácil", 20,
            "Qual é a pergunta?", "Esta explicação poderia revelar o gabarito.",
            List.of(new ReelRepository.Option("option-1", "Alternativa A")));

        when(repository.findSession("session-1", "user-1")).thenReturn(initial, withCurrentQuestion);
        when(repository.findNextQuestion("session-1", null, true)).thenReturn(question);
        when(repository.setCurrentQuestion("session-1", "user-1", "question-1")).thenReturn(true);

        ReelService.NextResult result = service.next("session-1", "user-1");
        String payload = new ObjectMapper().writeValueAsString(result);

        assertEquals("question-1", result.question().questionId());
        assertFalse(payload.contains("Esta explicação poderia revelar o gabarito."));
        assertFalse(payload.contains("explanation"));
    }

    private ReelRepository.Session session(String currentQuestionId, String lastQuestionId) {
        return new ReelRepository.Session("session-1", "user-1", "OPEN", "REEL", "2026-01-01T00:00:00Z", null,
            0, 0, 0, 0, 0, 0, currentQuestionId, lastQuestionId, List.of("Ciência"));
    }
}
