package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.repository.QuizRepository;
import com.quizly.service.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
public class QuizApprovalController {
    public record ApprovalSetting(boolean enabled) {}
    public record ReviewRequest(@NotBlank @Pattern(regexp="APPROVED|REJECTED") String decision) {}
    public record PendingQuiz(String id,String title,String description,String category,String difficulty,String authorId,String authorName,int questionCount,String createdAt) {}

    private final JdbcTemplate jdbc;
    private final QuizRepository quizzes;
    private final AuditRepository audit;

    public QuizApprovalController(JdbcTemplate jdbc,QuizRepository quizzes,AuditRepository audit) { this.jdbc=jdbc;this.quizzes=quizzes;this.audit=audit; }

    @GetMapping("/settings/quiz-approval")
    public ApprovalSetting getSetting() { return new ApprovalSetting(quizzes.approvalRequired()); }

    @PutMapping("/settings/quiz-approval")
    public ApprovalSetting updateSetting(@Valid @RequestBody ApprovalSetting request,Authentication authentication) {
        jdbc.update("INSERT INTO app_metadata(`key`,`value`) VALUES('community_quiz_approval_required',?) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)",Boolean.toString(request.enabled()));
        var admin=claims(authentication);
        audit.record(admin.id(),admin.role(),"QUIZ_APPROVAL_SETTING_CHANGED","SETTING","community_quiz_approval_required","enabled="+request.enabled());
        return request;
    }

    @GetMapping("/quizzes/pending-approval")
    public List<PendingQuiz> pendingQuizzes() {
        return jdbc.query("SELECT q.id,q.title,q.description,q.category,q.difficulty,q.author_id,u.name author_name,q.created_at,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id WHERE q.approval_status='PENDING' AND q.published=0 ORDER BY q.created_at,q.title",
            (rs,n)->new PendingQuiz(rs.getString("id"),rs.getString("title"),rs.getString("description"),rs.getString("category"),rs.getString("difficulty"),rs.getString("author_id"),rs.getString("author_name"),rs.getInt("question_count"),rs.getString("created_at")));
    }

    @PostMapping("/quizzes/{id}/approval")
    public PendingQuiz review(@PathVariable String id,@Valid @RequestBody ReviewRequest request,Authentication authentication) {
        boolean approve="APPROVED".equals(request.decision());
        if(!quizzes.reviewApproval(id,approve)) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz pendente não encontrado.");
        var admin=claims(authentication);
        audit.record(admin.id(),admin.role(),approve?"QUIZ_APPROVED":"QUIZ_REJECTED","QUIZ",id,"");
        return jdbc.query("SELECT q.id,q.title,q.description,q.category,q.difficulty,q.author_id,u.name author_name,q.created_at,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id WHERE q.id=?",
            rs->rs.next()?new PendingQuiz(rs.getString("id"),rs.getString("title"),rs.getString("description"),rs.getString("category"),rs.getString("difficulty"),rs.getString("author_id"),rs.getString("author_name"),rs.getInt("question_count"),rs.getString("created_at")):null,id);
    }

    private TokenService.Claims claims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims;
    }
}
