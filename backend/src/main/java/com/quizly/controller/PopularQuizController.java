package com.quizly.controller;

import com.quizly.repository.QuizRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.stream.IntStream;

@RestController
@RequestMapping("/api/quizzes")
@Tag(name = "Top Quizzes", description = "Os quizzes mais acessados da biblioteca.")
public class PopularQuizController {
    public record PopularQuiz(int rank, QuizRepository.QuizCard quiz, long accesses) {}

    private final JdbcTemplate jdbc;

    public PopularQuizController(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    @GetMapping("/popular")
    @Operation(summary = "Listar Top Quizzes", description = "Retorna os 100 quizzes mais acessados. A contagem representa tentativas iniciadas por usuários.")
    public List<PopularQuiz> popular() {
        List<PopularQuiz> rows=jdbc.query(
            "SELECT q.id,q.title,q.description,q.category,q.difficulty,q.time_per_question,q.color,q.tag,q.cover_data_url,q.author_id,COALESCE(u.name,'TryhardQuiz') author_name,q.approval_status,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count,COUNT(a.id) accesses " +
            "FROM quizzes q LEFT JOIN users u ON u.id=q.author_id LEFT JOIN quiz_attempts a ON a.quiz_id=q.id AND a.started_at>=COALESCE((SELECT `value` FROM app_metadata WHERE `key`='leaderboard_reset_quizz100'),'1000-01-01 00:00:00') WHERE q.published=1 " +
                "GROUP BY q.id ORDER BY accesses DESC,q.created_at DESC,q.title ASC LIMIT 100",
            (rs,n)->new PopularQuiz(0,new QuizRepository.QuizCard(rs.getString("id"),rs.getString("title"),rs.getString("description"),rs.getString("category"),rs.getString("difficulty"),rs.getInt("time_per_question"),rs.getInt("question_count"),rs.getString("color"),rs.getString("tag"),rs.getString("cover_data_url"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("approval_status")),rs.getLong("accesses")));
        return IntStream.range(0,rows.size()).mapToObj(i->{ PopularQuiz row=rows.get(i); return new PopularQuiz(i+1,row.quiz(),row.accesses()); }).toList();
    }
}
