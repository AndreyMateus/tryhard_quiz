package com.quizly.controller;

import com.quizly.service.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/diagnostic")
public class DiagnosticController {
    public record Subject(String name,int questionCount) {}
    public record Option(String id,String text) {}
    public record Question(String questionId,String topic,String difficulty,String text,List<Option> options) {}
    public record StartResult(String sessionId,String subject,int questionCount,List<Question> questions) {}
    public record Answer(@NotBlank String questionId,String selectedOptionId) {}
    public record SubmitRequest(@NotEmpty @Size(max=20) List<@Valid Answer> answers) {}
    public record TopicResult(String quizId,String topic,int answered,int correct,int masteryPercent) {}
    public record Recommendation(String quizId,String title,String category,int masteryPercent,String reason) {}
    public record Report(String subject,int analyzedQuestions,int overallMasteryPercent,String suggestedLevel,List<TopicResult> consolidated,List<TopicResult> partial,List<TopicResult> gaps,List<Recommendation> recommendations) {}
    private record QuestionRow(String questionId,String quizId,String title,String difficulty,String text) {}
    private record TopicAccumulator(String quizId,String title,int answered,int correct) {}

    private final JdbcTemplate jdbc;
    public DiagnosticController(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    @GetMapping("/subjects")
    public List<Subject> subjects() {
        return jdbc.query("SELECT q.category,COUNT(*) question_count FROM quizzes q JOIN questions p ON p.quiz_id=q.id WHERE q.published=1 GROUP BY q.category HAVING COUNT(*)>0 ORDER BY q.category COLLATE NOCASE",(rs,n)->new Subject(rs.getString("category"),rs.getInt("question_count")));
    }

    @PostMapping("/start")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public StartResult start(@RequestBody Map<String,String> body,Authentication authentication) {
        String userId=userId(authentication);
        String subject=body==null?null:body.get("subject");
        if(subject==null||subject.isBlank()||subject.length()>60) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Escolha uma matéria válida para o diagnóstico");
        List<QuestionRow> rows=jdbc.query("SELECT p.id question_id,q.id quiz_id,q.title,q.difficulty,p.text FROM questions p JOIN quizzes q ON q.id=p.quiz_id WHERE q.published=1 AND q.category=? ORDER BY RANDOM() LIMIT 15",(rs,n)->new QuestionRow(rs.getString("question_id"),rs.getString("quiz_id"),rs.getString("title"),rs.getString("difficulty"),rs.getString("text")),subject.trim());
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Não há questões publicadas nesta matéria");
        String sessionId=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO diagnostic_sessions(id,user_id,subject,total_questions) VALUES(?,?,?,?)",sessionId,userId,subject.trim(),rows.size());
        List<Question> questions=new ArrayList<>();
        for(QuestionRow row:rows) {
            jdbc.update("INSERT INTO diagnostic_session_questions(session_id,question_id,quiz_id) VALUES(?,?,?)",sessionId,row.questionId(),row.quizId());
            List<Option> options=jdbc.query("SELECT id,text FROM options WHERE question_id=? ORDER BY order_index",(rs,n)->new Option(rs.getString("id"),rs.getString("text")),row.questionId());
            questions.add(new Question(row.questionId(),row.title(),row.difficulty(),row.text(),options));
        }
        return new StartResult(sessionId,subject.trim(),questions.size(),questions);
    }

    @PostMapping("/{sessionId}/submit")
    @Transactional
    public Report submit(@PathVariable String sessionId,@Valid @RequestBody SubmitRequest request,Authentication authentication) {
        String userId=userId(authentication);
        List<Map<String,Object>> sessions=jdbc.queryForList("SELECT subject,total_questions,status FROM diagnostic_sessions WHERE id=? AND user_id=?",sessionId,userId);
        if(sessions.isEmpty()||!"OPEN".equals(sessions.get(0).get("status"))) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Diagnóstico não encontrado ou já concluído");
        String subject=String.valueOf(sessions.get(0).get("subject"));
        int expected=((Number)sessions.get(0).get("total_questions")).intValue();
        Map<String,Answer> answers=new LinkedHashMap<>();
        for(Answer answer:request.answers()) if(answers.put(answer.questionId(),answer)!=null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Questão enviada mais de uma vez");
        List<QuestionRow> questions=jdbc.query("SELECT p.id question_id,q.id quiz_id,q.title,q.difficulty,p.text FROM diagnostic_session_questions sq JOIN questions p ON p.id=sq.question_id JOIN quizzes q ON q.id=sq.quiz_id WHERE sq.session_id=? ORDER BY p.order_index,p.id",(rs,n)->new QuestionRow(rs.getString("question_id"),rs.getString("quiz_id"),rs.getString("title"),rs.getString("difficulty"),rs.getString("text")),sessionId);
        if(questions.size()!=expected||answers.size()!=expected||questions.stream().anyMatch(question->!answers.containsKey(question.questionId()))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Envie uma resposta para cada questão do diagnóstico");
        Map<String,int[]> topicCounts=new LinkedHashMap<>();
        int correctCount=0;
        for(QuestionRow question:questions) {
            Answer answer=answers.get(question.questionId());
            boolean correct=false;
            if(answer.selectedOptionId()!=null&&!answer.selectedOptionId().isBlank()) {
                List<Integer> options=jdbc.query("SELECT is_correct FROM options WHERE id=? AND question_id=?",(rs,n)->rs.getInt(1),answer.selectedOptionId(),question.questionId());
                if(options.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Alternativa inválida para uma das questões");
                correct=options.get(0)!=0;
            }
            if(jdbc.update("INSERT INTO diagnostic_answers(session_id,question_id,selected_option_id,is_correct) VALUES(?,?,?,?)",sessionId,question.questionId(),answer.selectedOptionId(),correct?1:0)==0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Não foi possível salvar as respostas do diagnóstico");
            int[] counts=topicCounts.computeIfAbsent(question.quizId(),key->new int[]{0,0}); counts[0]++; if(correct) { counts[1]++; correctCount++; }
        }
        if(jdbc.update("UPDATE diagnostic_sessions SET status='COMPLETED',finished_at=CURRENT_TIMESTAMP,correct_count=? WHERE id=? AND user_id=? AND status='OPEN'",correctCount,sessionId,userId)==0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Este diagnóstico já foi concluído");
        List<TopicResult> topics=new ArrayList<>();
        for(QuestionRow question:questions) if(topicCounts.containsKey(question.quizId())) {
            int[] counts=topicCounts.remove(question.quizId());
            topics.add(new TopicResult(question.quizId(),question.title(),counts[0],counts[1],Math.round(100f*counts[1]/counts[0])));
        }
        int total=questions.size(); int overall=Math.round(100f*correctCount/total);
        List<TopicResult> consolidated=topics.stream().filter(topic->topic.masteryPercent()>=75).toList();
        List<TopicResult> partial=topics.stream().filter(topic->topic.masteryPercent()>=40&&topic.masteryPercent()<75).toList();
        List<TopicResult> gaps=topics.stream().filter(topic->topic.masteryPercent()<40).toList();
        List<Recommendation> recommendations=new ArrayList<>();
        for(TopicResult gap:topics.stream().filter(topic->topic.masteryPercent()<70).sorted(java.util.Comparator.comparingInt(TopicResult::masteryPercent)).limit(4).toList()) {
            recommendations.add(new Recommendation(gap.quizId(),gap.topic(),subject,gap.masteryPercent(),gap.masteryPercent()<40?"Retome os fundamentos deste conteúdo.":"Pratique mais para consolidar este conteúdo."));
        }
        if(recommendations.isEmpty()) {
            recommendations.addAll(jdbc.query("SELECT id,title,category FROM quizzes WHERE published=1 AND category=? ORDER BY CASE difficulty WHEN 'Médio' THEN 0 WHEN 'Difícil' THEN 1 ELSE 2 END,title COLLATE NOCASE LIMIT 3",(rs,n)->new Recommendation(rs.getString("id"),rs.getString("title"),rs.getString("category"),overall,"Avance para um novo conteúdo desta matéria."),subject));
        }
        String level=overall<40?"Iniciante":overall<70?"Intermediário":overall<85?"Avançado":"Especialista";
        return new Report(subject,total,overall,level,consolidated,partial,gaps,recommendations);
    }

    @DeleteMapping("/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void abandon(@PathVariable String sessionId,Authentication authentication) {
        jdbc.update("DELETE FROM diagnostic_sessions WHERE id=? AND user_id=? AND status='OPEN'",sessionId,userId(authentication));
    }

    private String userId(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims.id();
    }
}
