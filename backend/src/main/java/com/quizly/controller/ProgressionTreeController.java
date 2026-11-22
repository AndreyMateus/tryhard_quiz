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

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api")
@Tag(name = "Árvore de progressão", description = "Trilhas por matéria com conteúdo desbloqueado pelo domínio demonstrado.")
@SecurityRequirement(name = "BearerAuth")
public class ProgressionTreeController {
    public record LearningContent(String id,String title,String description,String difficulty,int questionCount) {}
    public record Stage(String key,String title,int requiredMastery,boolean unlocked,List<LearningContent> content) {}
    public record SubjectPath(String subject,int masteryPercent,long answered,int unlockedStages,List<Stage> stages) {}
    public record ProgressionTree(String userId,String playerName,int experience,int level,int unlockedStages,int totalStages,List<SubjectPath> subjects) {}
    private record QuizRow(String id,String title,String description,String subject,String difficulty,int questionCount) {}
    private record Mastery(long answered,long correct) {}

    private static final List<String> STAGE_KEYS=List.of("beginner","intermediate","advanced","specialist");
    private static final List<String> STAGE_TITLES=List.of("Iniciante","Intermediário","Avançado","Especialista");
    private static final List<Integer> REQUIRED_MASTERY=List.of(0,50,70,85);
    private static final String ANSWERS="""
        SELECT q.category subject,aa.is_correct correct FROM attempt_answers aa
        JOIN quiz_attempts qa ON qa.id=aa.attempt_id JOIN quizzes q ON q.id=qa.quiz_id WHERE qa.user_id=?
        UNION ALL
        SELECT q.category subject,ra.is_correct correct FROM reel_answers ra
        JOIN reel_sessions rs ON rs.id=ra.session_id JOIN quizzes q ON q.id=ra.quiz_id WHERE rs.user_id=?
        """;

    private final JdbcTemplate jdbc;
    public ProgressionTreeController(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    @GetMapping("/users/me/progression")
    @Operation(summary = "Consultar minha árvore de progressão por matéria")
    public ProgressionTree mine(Authentication authentication) { return treeFor(claims(authentication).id()); }

    @GetMapping("/admin/users/{userId}/progression")
    @Operation(summary = "Consultar a árvore de progressão de um jogador como administrador")
    public ProgressionTree player(@PathVariable String userId) { return treeFor(userId); }

    private ProgressionTree treeFor(String userId) {
        List<Map<String,Object>> account=jdbc.queryForList("SELECT name,experience FROM users WHERE id=?",userId);
        if(account.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Jogador não encontrado");
        String playerName=String.valueOf(account.get(0).get("name"));
        int experience=((Number)account.get(0).get("experience")).intValue();
        int level=Math.min(75,experience/100+1);

        Map<String,Mastery> masteryBySubject=new LinkedHashMap<>();
        jdbc.query("SELECT subject,COUNT(*) answered,SUM(correct) correct FROM ("+ANSWERS+") a GROUP BY subject",
            rs->{ masteryBySubject.put(rs.getString("subject"),new Mastery(rs.getLong("answered"),rs.getLong("correct"))); },userId,userId);

        Map<String,List<QuizRow>> contentBySubject=new LinkedHashMap<>();
        jdbc.query("SELECT q.id,q.title,q.description,q.category,q.difficulty,(SELECT COUNT(*) FROM questions x WHERE x.quiz_id=q.id) question_count FROM quizzes q WHERE q.published=1 ORDER BY q.category COLLATE NOCASE,q.difficulty COLLATE NOCASE,q.title COLLATE NOCASE",
            rs->{String subject=rs.getString("category");contentBySubject.computeIfAbsent(subject,key->new ArrayList<>()).add(new QuizRow(rs.getString("id"),rs.getString("title"),rs.getString("description"),subject,rs.getString("difficulty"),rs.getInt("question_count")));});

        int unlockedStages=0,totalStages=contentBySubject.size()*STAGE_KEYS.size();
        List<SubjectPath> subjects=new ArrayList<>();
        for(var entry:contentBySubject.entrySet()) {
            String subject=entry.getKey();
            Mastery mastery=masteryBySubject.getOrDefault(subject,new Mastery(0,0));
            int percent=mastery.answered()==0?0:(int)Math.round(mastery.correct()*100.0/mastery.answered());
            List<Integer> difficultyRanks=entry.getValue().stream().map(quiz->difficultyRank(quiz.difficulty())).filter(rank->rank>=0).distinct().sorted().toList();
            List<Stage> stages=new ArrayList<>();
            int subjectUnlockedStages=0;
            for(int index=0;index<STAGE_KEYS.size();index++) {
                int stageIndex=index;
                int threshold=REQUIRED_MASTERY.get(index);
                boolean unlocked=percent>=threshold;
                if(unlocked) { subjectUnlockedStages++; unlockedStages++; }
                List<LearningContent> content=entry.getValue().stream().filter(quiz->belongsToStage(quiz.difficulty(),stageIndex,difficultyRanks)).map(quiz->new LearningContent(quiz.id(),quiz.title(),quiz.description(),quiz.difficulty(),quiz.questionCount())).toList();
                stages.add(new Stage(STAGE_KEYS.get(index),STAGE_TITLES.get(index),threshold,unlocked,content));
            }
            subjects.add(new SubjectPath(subject,percent,mastery.answered(),subjectUnlockedStages,stages));
        }
        return new ProgressionTree(userId,playerName,experience,level,unlockedStages,totalStages,subjects);
    }

    private boolean belongsToStage(String difficulty,int stageIndex,List<Integer> difficultyRanks) {
        if(stageIndex==3) return true;
        if(stageIndex>=difficultyRanks.size()) return false;
        return difficultyRank(difficulty)==difficultyRanks.get(stageIndex);
    }

    private int difficultyRank(String difficulty) {
        String normalized=Normalizer.normalize(difficulty==null?"":difficulty,Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT);
        return switch(normalized) { case "facil" -> 0; case "medio" -> 1; case "dificil" -> 2; default -> -1; };
    }

    private TokenService.Claims claims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims;
    }
}
