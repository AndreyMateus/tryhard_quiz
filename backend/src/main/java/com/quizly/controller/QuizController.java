package com.quizly.controller;

import com.quizly.repository.AttemptRepository;
import com.quizly.repository.AuditRepository;
import com.quizly.repository.QuizRepository;
import com.quizly.service.ExperienceService;
import com.quizly.service.DailyChallengeService;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
@Tag(name = "Biblioteca e tentativas", description = "Consulta da biblioteca pública, submissão de quizzes e manutenção administrativa do catálogo.")
public class QuizController {
    public record PublicOption(String id,String text) {}
    public record PublicQuestion(String id,String text,List<PublicOption> options) {}
    public record StartedAttempt(String attemptId,String quizId,String title,String category,int time,List<PublicQuestion> questions) {}
    public record AnswerInput(@NotBlank String questionId,String selectedOptionId,@NotNull Integer timeTaken) {}
    public record SubmitRequest(@NotNull List<@Valid AnswerInput> answers) {}
    public record Review(String questionId,String question,String selectedAnswer,String correctAnswer,boolean correct,String explanation,int timeTaken) {}
    public record AttemptResult(String attemptId,int score,int totalQuestions,int timeSpentSeconds,int experienceGained,int dailyChallengeBonusXp,List<Review> reviews) {}
    private final QuizRepository quizzes;
    private final AttemptRepository attempts;
    private final AuditRepository audit;
    private final ExperienceService experience;
    private final com.quizly.repository.UserRepository users;
    private final DailyChallengeService dailyChallenge;
    private final com.quizly.service.TeacherClassService teacherClasses;

    @org.springframework.beans.factory.annotation.Autowired
    public QuizController(QuizRepository quizzes,AttemptRepository attempts,AuditRepository audit,ExperienceService experience,com.quizly.repository.UserRepository users,DailyChallengeService dailyChallenge,com.quizly.service.TeacherClassService teacherClasses) {
        this.quizzes=quizzes; this.attempts=attempts; this.audit=audit; this.experience=experience; this.users=users; this.dailyChallenge=dailyChallenge; this.teacherClasses=teacherClasses;
    }

    public QuizController(QuizRepository quizzes,AttemptRepository attempts,AuditRepository audit,ExperienceService experience,com.quizly.repository.UserRepository users,DailyChallengeService dailyChallenge) {
        this(quizzes,attempts,audit,experience,users,dailyChallenge,null);
    }

    public QuizController(QuizRepository quizzes,AttemptRepository attempts,AuditRepository audit,ExperienceService experience,com.quizly.repository.UserRepository users) {
        this(quizzes,attempts,audit,experience,users,null);
    }

    public QuizController(QuizRepository quizzes,AttemptRepository attempts,AuditRepository audit,ExperienceService experience,JdbcTemplate jdbc) {
        this(quizzes,attempts,audit,experience,new com.quizly.repository.UserRepository(jdbc),null);
    }

    @GetMapping("/categories") @Operation(summary = "Listar categorias públicas")
    public List<String> categories() { return quizzes.categories(); }
    @GetMapping("/quizzes") @Operation(summary = "Buscar quizzes publicados", description = "Os filtros category, difficulty e search são opcionais.")
    public List<QuizRepository.QuizCard> list(@RequestParam(required=false) String category,@RequestParam(required=false) String difficulty,@RequestParam(required=false) String search) { return quizzes.list(category,difficulty,search); }

    @PostMapping("/attempts/start")
    @Operation(summary = "Iniciar uma tentativa", description = "Exige uma conta autenticada; a tentativa é associada ao usuário.")
    public StartedAttempt start(@RequestBody Map<String,String> body,Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if(body==null||body.get("quizId")==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"quizId é obrigatório");
        QuizRepository.QuizData quiz=quizzes.find(body.get("quizId"));
        if(quiz==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado");
        String attemptId=UUID.randomUUID().toString();
        String userId=claims.id();
        String classId=body.get("classId");
        if(classId!=null&&!classId.isBlank()) {
            if(teacherClasses==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Turmas não estão disponíveis");
            teacherClasses.authorizeAssignedQuiz(classId,quiz.id(),userId);
        } else classId=null;
        attempts.start(attemptId,quiz.id(),quiz.title(),userId,quiz.questions().size(),classId);
        if(userId!=null) audit.record(userId,roleFor(userId),"QUIZ_ATTEMPT_STARTED","QUIZ",quiz.id(),"");
        return new StartedAttempt(attemptId,quiz.id(),quiz.title(),quiz.category(),quiz.time(),quiz.questions().stream().map(q->new PublicQuestion(q.id(),q.text(),q.options().stream().map(o->new PublicOption(o.id(),o.text())).toList())).toList());
    }

    @PostMapping("/attempts/{attemptId}/submit")
    @Operation(summary = "Enviar todas as respostas de uma tentativa", description = "Exige a conta que iniciou a tentativa.")
    @Transactional
    public AttemptResult submit(@PathVariable String attemptId,@Valid @RequestBody SubmitRequest request,Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        AttemptRepository.AttemptData attempt=attempts.find(attemptId);
        if(attempt==null||attempt.finished()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Tentativa não encontrada ou já enviada");
        if(attempt.userId()==null||!attempt.userId().equals(claims.id())) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Tentativa não encontrada ou já enviada");
        QuizRepository.QuizData quiz=quizzes.find(attempt.quizId());
        Map<String,AnswerInput> submitted=new HashMap<>();
        for(AnswerInput answer:request.answers()) if(submitted.put(answer.questionId(),answer)!=null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Questão enviada mais de uma vez");
        if(submitted.size()!=quiz.questions().size()||quiz.questions().stream().anyMatch(q->!submitted.containsKey(q.id()))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Envie uma resposta para cada questão");
        int elapsed=0; for(AnswerInput answer:submitted.values()) { if(answer.timeTaken()<0||answer.timeTaken()>quiz.time()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Tempo de resposta inválido"); elapsed+=answer.timeTaken(); }
        if(elapsed>Duration.between(attempt.startedAt(),Instant.now()).getSeconds()+3) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"O tempo informado excede o tempo da tentativa");
        List<Review> reviews=new ArrayList<>(); List<AttemptRepository.AnswerToPersist> persisted=new ArrayList<>(); int score=0;
        for(QuizRepository.QuestionData question:quiz.questions()) {
            AnswerInput answer=submitted.get(question.id());
            QuizRepository.OptionData selected=question.options().stream().filter(o->o.id().equals(answer.selectedOptionId())).findFirst().orElse(null);
            QuizRepository.OptionData correct=question.options().stream().filter(QuizRepository.OptionData::correct).findFirst().orElseThrow();
            boolean isCorrect=selected!=null&&selected.correct(); if(isCorrect)score++;
            reviews.add(new Review(question.id(),question.text(),selected==null?null:selected.text(),correct.text(),isCorrect,question.explanation(),answer.timeTaken()));
            persisted.add(new AttemptRepository.AnswerToPersist(question.id(),selected==null?null:selected.id(),question.text(),selected==null?null:selected.text(),correct.text(),question.explanation(),isCorrect,answer.timeTaken()));
        }
        if(!attempts.finish(attemptId,score,elapsed,persisted)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Tentativa já enviada");
        int gained=experience.awardForAttempt(attempt.userId(),score,attemptId);
        int dailyBonus=dailyChallenge==null?0:dailyChallenge.completeIfDaily(attempt.userId(),attempt.quizId(),attemptId);
        gained+=dailyBonus;
        String actorRole=attempt.userId()==null?"GUEST":roleFor(attempt.userId());
        for(Review review:reviews) {
            audit.record(attempt.userId(),actorRole,review.correct()?"QUIZ_ANSWER_CORRECT":"QUIZ_ANSWER_INCORRECT","QUESTION",review.questionId(),
                "attemptId="+attemptId+";questionId="+review.questionId()+";quizId="+attempt.quizId());
        }
        if(attempt.userId()!=null) audit.record(attempt.userId(),roleFor(attempt.userId()),"QUIZ_ATTEMPT_COMPLETED","QUIZ",attempt.quizId(),"score="+score+";xp="+gained);
        return new AttemptResult(attemptId,score,quiz.questions().size(),elapsed,gained,dailyBonus,reviews);
    }

    @GetMapping("/attempts/mine")
    @Operation(summary = "Listar minhas tentativas")
    @SecurityRequirement(name = "BearerAuth")
    public List<AttemptRepository.AttemptSummary> myAttempts(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return attempts.history(claims.id());
    }

    @GetMapping("/admin/quizzes") @Operation(summary = "Listar todos os quizzes para administração") @SecurityRequirement(name = "BearerAuth")
    public List<QuizRepository.QuizCard> adminQuizzes() { return quizzes.listAll(); }

    @GetMapping("/admin/quizzes/{id}") @Operation(summary = "Consultar quiz para administração") @SecurityRequirement(name = "BearerAuth")
    public QuizRepository.QuizData adminQuiz(@PathVariable String id) {
        QuizRepository.QuizData quiz=quizzes.findForAdmin(id);
        if(quiz==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado");
        return quiz;
    }

    @PostMapping("/admin/quizzes") @ResponseStatus(HttpStatus.CREATED) @Operation(summary = "Criar quiz global") @SecurityRequirement(name = "BearerAuth")
    public Map<String,String> createQuiz(@Valid @RequestBody QuizRepository.QuizInput input,Authentication auth) {
        try { String id=quizzes.create(input); audit.record(actorId(auth),"ADMIN","ADMIN_QUIZ_CREATED","QUIZ",id,input.title()); return Map.of("id",id); }
        catch(IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,exception.getMessage()); }
    }

    @PutMapping("/admin/quizzes/{id}") @Operation(summary = "Atualizar quiz global") @SecurityRequirement(name = "BearerAuth")
    public void updateQuiz(@PathVariable String id,@Valid @RequestBody QuizRepository.QuizInput input,Authentication auth) {
        try { if(!quizzes.update(id,input)) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado"); audit.record(actorId(auth),"ADMIN","ADMIN_QUIZ_UPDATED","QUIZ",id,input.title()); }
        catch(IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,exception.getMessage()); }
    }

    @DeleteMapping("/admin/quizzes/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Operation(summary = "Arquivar quiz global") @SecurityRequirement(name = "BearerAuth")
    public void deleteQuiz(@PathVariable String id,Authentication auth) { if(!quizzes.delete(id)) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado"); audit.record(actorId(auth),"ADMIN","ADMIN_QUIZ_DELETED","QUIZ",id,""); }

    private String actorId(Authentication auth) {
        if(auth!=null && auth.getPrincipal() instanceof TokenService.Claims claims) return claims.id();
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    private String roleFor(String userId) {
        return users.findRoleById(userId);
    }
}


