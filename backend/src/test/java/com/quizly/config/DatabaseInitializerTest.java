package com.quizly.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

class DatabaseInitializerTest {
    @TempDir Path directory;

    @Test
    void recordsBaselineMigrationAndDoesNotDuplicateSeedDataOnRestart() throws Exception {
        var dataSource = new DriverManagerDataSource("jdbc:sqlite:" + directory.resolve("quizly-test.db"));
        var jdbc = new JdbcTemplate(dataSource);
        var initializer = new DatabaseInitializer(jdbc, new BCryptPasswordEncoder());
        var arguments = new DefaultApplicationArguments(new String[0]);

        initializer.run(arguments);
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM schema_migrations WHERE version=1", Integer.class));
        assertEquals(6, jdbc.queryForObject("SELECT COUNT(*) FROM quizzes", Integer.class));

        initializer.run(arguments);
        assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM schema_migrations", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM pragma_table_info('users') WHERE name='avatar_data_url'", Integer.class));
        assertEquals(6, jdbc.queryForObject("SELECT COUNT(*) FROM quizzes", Integer.class));
    }

    @Test
    void backfillsCorrectAndIncorrectAnswerEventsOnlyOnce() {
        var dataSource = new DriverManagerDataSource("jdbc:sqlite:" + directory.resolve("quizly-backfill-test.db"));
        var jdbc = new JdbcTemplate(dataSource);
        var initializer = new DatabaseInitializer(jdbc, new BCryptPasswordEncoder());
        var arguments = new DefaultApplicationArguments(new String[0]);
        initializer.run(arguments);

        jdbc.update("INSERT INTO users(id,name,email,password_hash,role) VALUES('u1','Pessoa','pessoa@example.test','hash','USER')");
        jdbc.update("INSERT INTO quiz_attempts(id,quiz_id,quiz_title,user_id,started_at,finished_at,total_questions) VALUES('a1','space','Espaço','u1','2026-11-17 10:00:00','2026-11-17 10:01:00',2)");
        jdbc.update("INSERT INTO attempt_answers(id,attempt_id,question_id,question_text,correct_answer,explanation,is_correct,points_awarded,time_taken_seconds) VALUES('aa1','a1','space-q1','Pergunta 1','A','',1,1,4),('aa2','a1','space-q2','Pergunta 2','B','',0,0,5)");
        jdbc.update("INSERT INTO reel_sessions(id,user_id,status,started_at,finished_at,total_questions) VALUES('r1','u1','FINISHED','2026-11-17 11:00:00','2026-11-17 11:01:00',2)");
        jdbc.update("INSERT INTO reel_answers(id,session_id,quiz_id,question_id,question_text,correct_answer,is_correct,combo_after,xp_awarded,time_taken_seconds,answered_at) VALUES('ra1','r1','space','space-q1','Pergunta 1','A',1,1,3,4,'2026-11-17 11:00:10'),('ra2','r1','space','space-q2','Pergunta 2','B',0,0,1,5,'2026-11-17 11:00:20')");

        jdbc.update("DELETE FROM schema_migrations WHERE version IN (2,3)");
        initializer.run(arguments);

        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='QUIZ_ANSWER_CORRECT'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='QUIZ_ANSWER_INCORRECT'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='REEL_ANSWER_CORRECT'", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='REEL_ANSWER_INCORRECT'", Integer.class));

        initializer.run(arguments);
        assertEquals(4, jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE resource_type='QUESTION'", Integer.class));
    }
}
