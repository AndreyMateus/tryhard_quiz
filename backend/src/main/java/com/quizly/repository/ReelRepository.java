package com.quizly.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public class ReelRepository {
    public record Session(String id,String userId,String status,String mode,String startedAt,String finishedAt,int totalQuestions,int correctCount,int incorrectCount,int currentCombo,int bestCombo,int totalExperience,String currentQuestionId,String lastQuestionId,List<String> categories) {}
    public record Option(String id,String text) {}
    public record Question(String questionId,String quizId,String quizTitle,String category,String difficulty,int time,String text,String explanation,List<Option> options) {}
    public record AnswerMaterial(String quizId,String questionId,String questionText,String explanation,String selectedAnswer,String correctAnswer,boolean correct,int time) {}
    public record UserStats(int sessions,int totalQuestions,int correctCount,int incorrectCount,int bestCombo,int totalExperience) {}

    private final JdbcTemplate jdbc;

    public ReelRepository(JdbcTemplate jdbc) {
        this.jdbc=jdbc;
    }

    public void createSession(String id,String userId,List<String> categories) {
        createSession(id,userId,categories,"REEL");
    }

    public void createSession(String id,String userId,List<String> categories,String mode) {
        jdbc.update("INSERT INTO reel_sessions(id,user_id,status,mode,started_at) VALUES(?,?,'OPEN',?,CURRENT_TIMESTAMP)",id,userId,mode);
        for(String category:categories) jdbc.update("INSERT INTO reel_session_categories(session_id,category) VALUES(?,?)",id,category);
    }

    public Session findSession(String id,String userId) {
        List<Session> rows=jdbc.query("SELECT id,user_id,status,mode,started_at,finished_at,total_questions,correct_count,incorrect_count,current_combo,best_combo,total_experience,current_question_id,last_question_id FROM reel_sessions WHERE id=? AND user_id=?",
            (rs,n)->new Session(rs.getString("id"),rs.getString("user_id"),rs.getString("status"),rs.getString("mode"),rs.getString("started_at"),rs.getString("finished_at"),rs.getInt("total_questions"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("current_combo"),rs.getInt("best_combo"),rs.getInt("total_experience"),rs.getString("current_question_id"),rs.getString("last_question_id"),List.of()),id,userId);
        if(rows.isEmpty()) return null;
        Session session=rows.get(0);
        List<String> categories=jdbc.query("SELECT category FROM reel_session_categories WHERE session_id=? ORDER BY category",(rs,n)->rs.getString(1),id);
        return new Session(session.id(),session.userId(),session.status(),session.mode(),session.startedAt(),session.finishedAt(),session.totalQuestions(),session.correctCount(),session.incorrectCount(),session.currentCombo(),session.bestCombo(),session.totalExperience(),session.currentQuestionId(),session.lastQuestionId(),categories);
    }

    public java.util.Map<String,Integer> adaptiveCategoryPressure(String sessionId) {
        List<String[]> recent=jdbc.query("SELECT q.category,a.is_correct FROM reel_answers a JOIN quizzes q ON q.id=a.quiz_id WHERE a.session_id=? ORDER BY a.answered_at DESC,a.id DESC LIMIT 30",(rs,n)->new String[]{rs.getString("category"),String.valueOf(rs.getInt("is_correct"))},sessionId);
        java.util.Collections.reverse(recent);
        java.util.Map<String,Integer> pressure=new java.util.HashMap<>();
        for(String[] answer:recent) {
            String category=answer[0];
            int current=pressure.getOrDefault(category,0);
            pressure.put(category,"0".equals(answer[1])?Math.min(8,current+2):Math.max(0,current-1));
        }
        return pressure;
    }

    public String findWeakCategory(String sessionId) {
        List<String> rows = jdbc.query(
            "SELECT z.category FROM reel_answers a JOIN quizzes z ON z.id=a.quiz_id WHERE a.session_id=? AND a.is_correct=0 GROUP BY z.category ORDER BY COUNT(*) DESC, MAX(a.answered_at) DESC LIMIT 1",
            (rs, n) -> rs.getString("category"), sessionId);
        return rows.isEmpty() ? null : rows.get(0);
    }

    public Question findNextQuestion(String sessionId,String avoidQuestionId,boolean unseenOnly,String targetCategory) {
        return findNextQuestion(sessionId,avoidQuestionId,unseenOnly,targetCategory,null,0);
    }

    public Question findNextQuestion(String sessionId,String avoidQuestionId,boolean unseenOnly,String targetCategory,String mode,int difficultyStage) {
        String unseenClause=unseenOnly?" AND NOT EXISTS (SELECT 1 FROM reel_answers a WHERE a.session_id=? AND a.question_id=q.id)":"";
        String avoidClause=avoidQuestionId==null?"":" AND q.id<>?";
        String categoryClause=targetCategory==null?"":" AND z.category=?";
        String difficultyClause="";
        String difficultyOrder="";
        if("BOSS20".equals(mode)) difficultyClause=" AND z.difficulty='Difícil'";
        if("SURVIVAL".equals(mode)) {
            difficultyClause=" AND CASE z.difficulty WHEN 'Fácil' THEN 0 WHEN 'Médio' THEN 1 WHEN 'Difícil' THEN 2 ELSE 0 END<=?";
            difficultyOrder="CASE z.difficulty WHEN 'Fácil' THEN 0 WHEN 'Médio' THEN 1 WHEN 'Difícil' THEN 2 ELSE 0 END DESC,";
        }
        String sql="SELECT q.id question_id,z.id quiz_id,z.title quiz_title,z.category,z.difficulty,z.time_per_question,q.text question_text,q.explanation FROM questions q JOIN quizzes z ON z.id=q.quiz_id WHERE z.published=1 AND EXISTS (SELECT 1 FROM reel_session_categories c WHERE c.session_id=? AND c.category=z.category)"+categoryClause+difficultyClause+unseenClause+avoidClause+" ORDER BY "+difficultyOrder+"RAND() LIMIT 1";
        java.util.ArrayList<Object> args=new java.util.ArrayList<>();
        args.add(sessionId);
        if(targetCategory!=null) args.add(targetCategory);
        if("SURVIVAL".equals(mode)) args.add(difficultyStage);
        if(unseenOnly) args.add(sessionId);
        if(avoidQuestionId!=null) args.add(avoidQuestionId);
        List<Question> rows=jdbc.query(sql,(rs,n)->new Question(rs.getString("question_id"),rs.getString("quiz_id"),rs.getString("quiz_title"),rs.getString("category"),rs.getString("difficulty"),rs.getInt("time_per_question"),rs.getString("question_text"),rs.getString("explanation"),List.of()),args.toArray());
        if(rows.isEmpty()) return null;
        Question question=rows.get(0);
        List<Option> options=jdbc.query("SELECT id,text FROM options WHERE question_id=? ORDER BY order_index",(rs,n)->new Option(rs.getString("id"),rs.getString("text")),question.questionId());
        return new Question(question.questionId(),question.quizId(),question.quizTitle(),question.category(),question.difficulty(),question.time(),question.text(),question.explanation(),options);
    }

    public Question findNextQuestion(String sessionId,String avoidQuestionId,boolean unseenOnly) {
        return findNextQuestion(sessionId,avoidQuestionId,unseenOnly,null);
    }

    public boolean setCurrentQuestion(String sessionId,String userId,String questionId) {
        return jdbc.update("UPDATE reel_sessions SET current_question_id=?,last_question_id=? WHERE id=? AND user_id=? AND status='OPEN' AND current_question_id IS NULL",questionId,questionId,sessionId,userId)>0;
    }

    public AnswerMaterial answerMaterial(String questionId,String selectedOptionId) {
        List<AnswerMaterial> rows=jdbc.query("SELECT z.id quiz_id,q.id question_id,q.text question_text,q.explanation, (SELECT o.text FROM options o WHERE o.question_id=q.id AND o.is_correct=1 LIMIT 1) correct_answer, (SELECT o.text FROM options o WHERE o.id=? AND o.question_id=q.id) selected_answer, COALESCE((SELECT o.is_correct FROM options o WHERE o.id=? AND o.question_id=q.id),0) selected_correct,z.time_per_question FROM questions q JOIN quizzes z ON z.id=q.quiz_id WHERE q.id=? AND z.published=1",
            (rs,n)->new AnswerMaterial(rs.getString("quiz_id"),rs.getString("question_id"),rs.getString("question_text"),rs.getString("explanation"),rs.getString("selected_answer"),rs.getString("correct_answer"),rs.getInt("selected_correct")!=0,rs.getInt("time_per_question")),selectedOptionId,selectedOptionId,questionId);
        return rows.isEmpty()?null:rows.get(0);
    }

    public void saveAnswer(String id,String sessionId,String userId,AnswerMaterial answer,String selectedOptionId,boolean correct,int combo,int experience,int timeTaken) {
        jdbc.update("INSERT INTO reel_answers(id,session_id,quiz_id,question_id,question_text,selected_option_id,selected_answer,correct_answer,explanation,is_correct,combo_after,xp_awarded,time_taken_seconds,answered_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)",id,sessionId,answer.quizId(),answer.questionId(),answer.questionText(),selectedOptionId,answer.selectedAnswer(),answer.correctAnswer(),answer.explanation()==null?"":answer.explanation(),correct?1:0,combo,experience,timeTaken);
        int changed=jdbc.update("UPDATE reel_sessions SET total_questions=total_questions+1,correct_count=correct_count+?,incorrect_count=incorrect_count+?,current_combo=?,best_combo=GREATEST(best_combo,?),total_experience=total_experience+?,current_question_id=NULL,last_question_id=? WHERE id=? AND user_id=? AND status='OPEN' AND current_question_id=?",
            correct?1:0,correct?0:1,combo,combo,experience,answer.questionId(),sessionId,userId,answer.questionId());
        if(changed==0) throw new IllegalStateException("A pergunta atual desta sessão mudou. Atualize o modo Reel e tente novamente.");
    }

    public boolean finish(String sessionId,String userId) {
        return jdbc.update("UPDATE reel_sessions SET status='FINISHED',finished_at=CURRENT_TIMESTAMP,current_question_id=NULL WHERE id=? AND user_id=? AND status='OPEN'",sessionId,userId)>0;
    }

    public UserStats userStats(String userId) {
        return jdbc.queryForObject("SELECT (SELECT COUNT(*) FROM reel_sessions WHERE user_id=?) sessions,(SELECT COALESCE(SUM(total_questions),0) FROM reel_sessions WHERE user_id=?) total_questions,(SELECT COALESCE(SUM(correct_count),0) FROM reel_sessions WHERE user_id=?) correct_count,(SELECT COALESCE(SUM(incorrect_count),0) FROM reel_sessions WHERE user_id=?) incorrect_count,(SELECT COALESCE(MAX(best_combo),0) FROM reel_sessions WHERE user_id=?) best_combo,(SELECT COALESCE(SUM(total_experience),0) FROM reel_sessions WHERE user_id=?) total_experience",
            (rs,n)->new UserStats(rs.getInt("sessions"),rs.getInt("total_questions"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("best_combo"),rs.getInt("total_experience")),userId,userId,userId,userId,userId,userId);
    }

    public String newId() {
        return UUID.randomUUID().toString();
    }
}
