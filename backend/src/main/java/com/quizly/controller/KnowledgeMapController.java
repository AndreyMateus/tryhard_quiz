package com.quizly.controller;

import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api")
@Tag(name = "Mapa de domínio", description = "Precisão por categoria e temas que precisam de reforço.")
@SecurityRequirement(name = "BearerAuth")
public class KnowledgeMapController {
    public record SubjectMastery(String subject, long answered, long correct, int masteryPercent) {}
    public record WeakTopic(String subject, String topic, long answered, long correct, int masteryPercent) {}
    public record KnowledgeMap(String userId, String playerName, long answered, long correct, int masteryPercent,
                               List<SubjectMastery> subjects, List<WeakTopic> weakTopics) {}

    private static final String ANSWERS = """
        SELECT q.category subject,q.title topic,aa.is_correct correct
        FROM attempt_answers aa
        JOIN quiz_attempts qa ON qa.id=aa.attempt_id
        JOIN quizzes q ON q.id=qa.quiz_id
        WHERE qa.user_id=?
        UNION ALL
        SELECT q.category subject,q.title topic,ra.is_correct correct
        FROM reel_answers ra
        JOIN reel_sessions rs ON rs.id=ra.session_id
        JOIN quizzes q ON q.id=ra.quiz_id
        WHERE rs.user_id=?
        """;

    private final JdbcTemplate jdbc;

    public KnowledgeMapController(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    @GetMapping("/users/me/knowledge")
    @Operation(summary = "Consultar meu mapa de domínio por matéria")
    public KnowledgeMap mine(Authentication authentication) {
        TokenService.Claims claims=claims(authentication);
        return knowledgeFor(claims.id());
    }

    @GetMapping("/admin/users/{userId}/knowledge")
    @Operation(summary = "Consultar o mapa de domínio de um jogador como administrador")
    public KnowledgeMap player(@PathVariable String userId) { return knowledgeFor(userId); }

    private KnowledgeMap knowledgeFor(String userId) {
        List<String> names=jdbc.query("SELECT name FROM users WHERE id=?",(rs,row)->rs.getString("name"),userId);
        if(names.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Jogador não encontrado");
        List<SubjectMastery> subjects=jdbc.query(
            "SELECT subject,COUNT(*) answered,SUM(correct) correct FROM ("+ANSWERS+") answers GROUP BY subject ORDER BY (SUM(correct)*1.0/COUNT(*)) ASC,COUNT(*) DESC,subject COLLATE NOCASE ASC",
            (rs,row)->new SubjectMastery(rs.getString("subject"),rs.getLong("answered"),rs.getLong("correct"),percent(rs.getLong("correct"),rs.getLong("answered"))),userId,userId);
        List<WeakTopic> weakTopics=jdbc.query(
            "SELECT subject,topic,COUNT(*) answered,SUM(correct) correct FROM ("+ANSWERS+") answers GROUP BY subject,topic HAVING COUNT(*)>=3 AND SUM(correct)*1.0/COUNT(*)<0.60 ORDER BY SUM(correct)*1.0/COUNT(*) ASC,COUNT(*) DESC,topic COLLATE NOCASE ASC LIMIT 8",
            (rs,row)->new WeakTopic(rs.getString("subject"),rs.getString("topic"),rs.getLong("answered"),rs.getLong("correct"),percent(rs.getLong("correct"),rs.getLong("answered"))),userId,userId);
        long answered=subjects.stream().mapToLong(SubjectMastery::answered).sum();
        long correct=subjects.stream().mapToLong(SubjectMastery::correct).sum();
        return new KnowledgeMap(userId,names.get(0),answered,correct,percent(correct,answered),subjects,weakTopics);
    }

    private int percent(long correct,long answered) { return answered==0?0:(int)Math.round(correct*100.0/answered); }

    private TokenService.Claims claims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims;
    }
}
