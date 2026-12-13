package com.quizly.controller;

import com.quizly.repository.QuizRepository;
import com.quizly.service.DailyChallengeService;
import com.quizly.service.TokenService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

@RestController
@RequestMapping("/api")
public class LearningController {
    public record ReviewOption(String id, String text) {}
    public record ReviewQuestion(String id, String quizId, String quizTitle, String category, String text, String explanation, String correctOptionId, String correctAnswer, int incorrectCount, List<ReviewOption> options) {}
    public record ReviewAnswer(boolean correct, String correctAnswer, String explanation, boolean resolved) {}
    public record CategoryInsight(String category, int answers, int correct, int accuracy) {}
    public record ActivityPoint(String date, int answers, int correct) {}
    public record Insights(List<CategoryInsight> categories, List<ActivityPoint> activity, List<QuizRepository.QuizCard> recommendations) {}
    public record DailyChallengeView(String date, QuizRepository.QuizCard quiz, boolean completedToday, int currentStreak, int bestStreak, int bonusXp) {}

    private final JdbcTemplate jdbc;
    private final QuizRepository quizzes;
    private final DailyChallengeService daily;
    public LearningController(JdbcTemplate jdbc, QuizRepository quizzes, DailyChallengeService daily) { this.jdbc=jdbc; this.quizzes=quizzes; this.daily=daily; }

    @GetMapping("/users/me/review")
    public List<ReviewQuestion> review(Authentication auth) {
        String userId = userId(auth);
        List<String[]> rows = jdbc.query("""
            SELECT q.id,q.quiz_id,z.title,z.category,q.text,q.explanation,
              (SELECT o.id FROM options o WHERE o.question_id=q.id AND o.is_correct=1 LIMIT 1) correct_id,
              (SELECT o.text FROM options o WHERE o.question_id=q.id AND o.is_correct=1 LIMIT 1) correct_text,
              (SELECT COUNT(*) FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id WHERE a.user_id=? AND aa.question_id=q.id AND aa.is_correct=0)+
              (SELECT COUNT(*) FROM reel_answers ra JOIN reel_sessions s ON s.id=ra.session_id WHERE s.user_id=? AND ra.question_id=q.id AND ra.is_correct=0) incorrect_count
            FROM questions q JOIN quizzes z ON z.id=q.quiz_id
            WHERE z.published=1 AND (
              EXISTS(SELECT 1 FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id WHERE a.user_id=? AND aa.question_id=q.id AND aa.is_correct=0)
              OR EXISTS(SELECT 1 FROM reel_answers ra JOIN reel_sessions s ON s.id=ra.session_id WHERE s.user_id=? AND ra.question_id=q.id AND ra.is_correct=0)
            ) AND NOT EXISTS(SELECT 1 FROM review_answers r WHERE r.user_id=? AND r.question_id=q.id AND r.is_correct=1)
            ORDER BY incorrect_count DESC,z.category,z.title,q.order_index
            """, (rs,n)->new String[]{rs.getString("id"),rs.getString("quiz_id"),rs.getString("title"),rs.getString("category"),rs.getString("text"),rs.getString("explanation"),rs.getString("correct_id"),rs.getString("correct_text"),rs.getString("incorrect_count")}, userId,userId,userId,userId,userId);
        List<ReviewQuestion> result = new ArrayList<>();
        for(String[] row:rows) {
            List<ReviewOption> options=jdbc.query("SELECT id,text FROM options WHERE question_id=? ORDER BY order_index",(rs,n)->new ReviewOption(rs.getString(1),rs.getString(2)),row[0]);
            result.add(new ReviewQuestion(row[0],row[1],row[2],row[3],row[4],row[5],row[6],row[7],Integer.parseInt(row[8]),options));
        }
        return result;
    }

    @PostMapping("/users/me/review/{questionId}/answer")
    public ReviewAnswer answerReview(@PathVariable String questionId, @RequestBody Map<String,String> body, Authentication auth) {
        String userId=userId(auth); String optionId=body==null?null:body.get("selectedOptionId");
        if(optionId==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Escolha uma alternativa");
        Integer hasMistake=jdbc.queryForObject("SELECT (EXISTS(SELECT 1 FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id WHERE a.user_id=? AND aa.question_id=? AND aa.is_correct=0) OR EXISTS(SELECT 1 FROM reel_answers ra JOIN reel_sessions s ON s.id=ra.session_id WHERE s.user_id=? AND ra.question_id=? AND ra.is_correct=0))",Integer.class,userId,questionId,userId,questionId);
        if(hasMistake==null||hasMistake==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Questão não encontrada para revisão");
        List<String[]> option=jdbc.query("SELECT o.id,o.text,o.is_correct,q.explanation,q.quiz_id FROM options o JOIN questions q ON q.id=o.question_id JOIN quizzes z ON z.id=q.quiz_id WHERE o.id=? AND q.id=? AND z.published=1",(rs,n)->new String[]{rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5)},optionId,questionId);
        if(option.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Alternativa inválida");
        String correctId=jdbc.queryForObject("SELECT id FROM options WHERE question_id=? AND is_correct=1 LIMIT 1",String.class,questionId);
        String correctText=jdbc.queryForObject("SELECT text FROM options WHERE id=?",String.class,correctId);
        boolean correct="1".equals(option.get(0)[2]);
        jdbc.update("INSERT INTO review_answers(id,user_id,question_id,quiz_id,selected_option_id,is_correct) VALUES(?,?,?,?,?,?)",UUID.randomUUID().toString(),userId,questionId,option.get(0)[4],optionId,correct?1:0);
        return new ReviewAnswer(correct,correctText,option.get(0)[3],correct);
    }

    @GetMapping("/users/me/insights")
    public Insights insights(Authentication auth) {
        String userId=userId(auth);
        List<Object[]> raw=jdbc.query("""
            SELECT category,is_correct,day FROM (
              SELECT z.category,aa.is_correct,DATE(COALESCE(a.finished_at,a.started_at)) day FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id JOIN quizzes z ON z.id=a.quiz_id WHERE a.user_id=?
              UNION ALL
              SELECT z.category,ra.is_correct,DATE(ra.answered_at) day FROM reel_answers ra JOIN reel_sessions s ON s.id=ra.session_id JOIN quizzes z ON z.id=ra.quiz_id WHERE s.user_id=?
            ) AS learning_activity WHERE day>=?
            """,(rs,n)->new Object[]{rs.getString(1),rs.getInt(2)!=0,rs.getString(3)},userId,userId,LocalDate.now(ZoneId.of("America/Sao_Paulo")).minusDays(13).toString());
        Map<String,int[]> totals=new HashMap<>(); Map<String,int[]> activity=new HashMap<>();
        for(Object[] row:raw) { String cat=(String)row[0],date=(String)row[2]; boolean correct=(boolean)row[1]; int[] c=totals.computeIfAbsent(cat,k->new int[2]); c[0]++; if(correct)c[1]++; int[] d=activity.computeIfAbsent(date,k->new int[2]); d[0]++; if(correct)d[1]++; }
        List<CategoryInsight> categories=totals.entrySet().stream().map(e->new CategoryInsight(e.getKey(),e.getValue()[0],e.getValue()[1],Math.round(100f*e.getValue()[1]/e.getValue()[0]))).sorted(Comparator.comparingInt(CategoryInsight::accuracy).thenComparing(CategoryInsight::category)).toList();
        LocalDate today=LocalDate.now(ZoneId.of("America/Sao_Paulo")); List<ActivityPoint> points=new ArrayList<>();
        for(int i=13;i>=0;i--){String date=today.minusDays(i).toString();int[] value=activity.getOrDefault(date,new int[2]);points.add(new ActivityPoint(date,value[0],value[1]));}
        List<QuizRepository.QuizCard> recommendations=new ArrayList<>();
        for(CategoryInsight insight:categories){for(QuizRepository.QuizCard quiz:quizzes.list(insight.category(),null,null)){if(recommendations.stream().noneMatch(item->item.id().equals(quiz.id())))recommendations.add(quiz);if(recommendations.size()>=4)break;}if(recommendations.size()>=4)break;}
        return new Insights(categories,points,recommendations);
    }

    @GetMapping("/daily-challenge")
    public DailyChallengeView daily(Authentication auth) { DailyChallengeService.Challenge c=daily.current(userId(auth)); return new DailyChallengeView(c.date(),c.quiz(),c.completedToday(),c.currentStreak(),c.bestStreak(),c.bonusXp()); }

    private String userId(Authentication auth) {
        if(auth==null||!(auth.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims.id();
    }
}
