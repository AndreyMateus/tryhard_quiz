package com.quizly.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;

@Repository
public class AttemptRepository {
    public record AttemptData(String id,String quizId,String userId,Instant startedAt,boolean finished) {}
    public record AttemptSummary(String id,String quizId,String title,int score,int correctCount,int totalQuestions,int timeSpentSeconds,Instant startedAt,Instant finishedAt) {}
    public record AnswerToPersist(String questionId,String selectedOptionId,String question,String selectedAnswer,String correctAnswer,String explanation,boolean correct,int timeTaken) {}
    private final JdbcTemplate jdbc;
    public AttemptRepository(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    public void start(String id,String quizId,String quizTitle,String userId,int questionCount) {
        start(id,quizId,quizTitle,userId,questionCount,null);
    }

    public void start(String id,String quizId,String quizTitle,String userId,int questionCount,String classId) {
        jdbc.update("INSERT INTO quiz_attempts(id,quiz_id,quiz_title,user_id,started_at,total_questions,class_id) VALUES(?,?,?,?,?,?,?)",id,quizId,quizTitle,userId,Timestamp.from(Instant.now()),questionCount,classId);
    }

    public AttemptData find(String id) {
        return jdbc.query("SELECT id,quiz_id,user_id,started_at,finished_at FROM quiz_attempts WHERE id=?",(rs,n)->new AttemptData(rs.getString("id"),rs.getString("quiz_id"),rs.getString("user_id"),rs.getTimestamp("started_at").toInstant(),rs.getTimestamp("finished_at")!=null),id).stream().findFirst().orElse(null);
    }

    @Transactional public boolean finish(String id,int score,int timeSpent,List<AnswerToPersist> answers) {
        if(jdbc.update("UPDATE quiz_attempts SET finished_at=?,total_score=?,correct_count=?,time_spent_seconds=? WHERE id=? AND finished_at IS NULL",Timestamp.from(Instant.now()),score*100,score,timeSpent,id)==0)return false;
        for(AnswerToPersist answer:answers) {
            jdbc.update("INSERT INTO attempt_answers(id,attempt_id,question_id,selected_option_id,question_text,selected_answer,correct_answer,explanation,is_correct,points_awarded,time_taken_seconds) VALUES(?,?,?,?,?,?,?,?,?,?,?)",UUID.randomUUID().toString(),id,answer.questionId(),answer.selectedOptionId(),answer.question(),answer.selectedAnswer(),answer.correctAnswer(),answer.explanation(),answer.correct()?1:0,answer.correct()?100:0,answer.timeTaken());
        }
        return true;
    }

    public List<AttemptSummary> history(String userId) {
        return jdbc.query("SELECT a.id,a.quiz_id,a.quiz_title,a.total_score,a.correct_count,a.total_questions,a.time_spent_seconds,a.started_at,a.finished_at FROM quiz_attempts a WHERE a.user_id=? AND a.finished_at IS NOT NULL ORDER BY a.finished_at DESC",(rs,n)->new AttemptSummary(rs.getString("id"),rs.getString("quiz_id"),rs.getString("quiz_title"),rs.getInt("total_score"),rs.getInt("correct_count"),rs.getInt("total_questions"),rs.getInt("time_spent_seconds"),rs.getTimestamp("started_at").toInstant(),rs.getTimestamp("finished_at").toInstant()),userId);
    }
}


