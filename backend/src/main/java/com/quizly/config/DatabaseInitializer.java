package com.quizly.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
public class DatabaseInitializer implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final LegacySqliteImporter legacyImporter;

    @org.springframework.beans.factory.annotation.Autowired
    public DatabaseInitializer(JdbcTemplate jdbc, PasswordEncoder passwords,LegacySqliteImporter legacyImporter) {
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.legacyImporter=legacyImporter;
    }

    public DatabaseInitializer(JdbcTemplate jdbc,PasswordEncoder passwords) { this(jdbc,passwords,new LegacySqliteImporter(jdbc)); }

    @Override public void run(ApplicationArguments args) {
        if (isMySql()) {
            initializeMySqlSchema();
            legacyImporter.importIfNeeded();
            seedAdmin();
            seedQuizzesOnce();
            seedInstitutionQuizzes();
            seedQuizCategories();
            return;
        }
        jdbc.execute("PRAGMA foreign_keys=ON");
        jdbc.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, description TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        Integer schemaVersion=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM schema_migrations",Integer.class);
        if(schemaVersion==null || schemaVersion<1) {
            applyMigrationV1();
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(1,?)","Baseline do schema SQLite do TryhardQuiz");
            schemaVersion=1;
        }
        if(schemaVersion<2) {
            applyMigrationV2();
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(2,?)","Auditoria individual de respostas de quiz e Reel");
            schemaVersion=2;
        }
        if(schemaVersion<3) {
            ensureColumn("users", "avatar_data_url", "avatar_data_url TEXT");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(3,?)","Foto de perfil de usuário");
            schemaVersion=3;
        }
        if(schemaVersion<4) {
            ensureColumn("quizzes", "cover_data_url", "cover_data_url TEXT");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(4,?)","Capa personalizada de quiz");
        }
        if(schemaVersion<5) {
            ensureColumn("users", "public_bio", "public_bio TEXT NOT NULL DEFAULT ''");
            ensureColumn("users", "instagram_url", "instagram_url TEXT NOT NULL DEFAULT ''");
            ensureColumn("users", "youtube_url", "youtube_url TEXT NOT NULL DEFAULT ''");
            ensureColumn("users", "twitch_url", "twitch_url TEXT NOT NULL DEFAULT ''");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(5,?)","Informações do perfil público");
        }
        if(schemaVersion<6) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS content_reports (id TEXT PRIMARY KEY, target_type TEXT NOT NULL CHECK(target_type IN ('QUIZ','PLAYER')), target_id TEXT NOT NULL, target_label TEXT NOT NULL, target_author_id TEXT, reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL, reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','RESOLVED','DISMISSED')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL, reviewed_at TEXT, resolution_note TEXT NOT NULL DEFAULT '')");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_content_reports_status_created ON content_reports(status,created_at DESC)");
            jdbc.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_content_reports_open_reporter_target ON content_reports(reporter_id,target_type,target_id) WHERE status='OPEN' AND reporter_id IS NOT NULL");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(6,?)","Denúncias de quizzes e jogadores");
            schemaVersion=6;
        }
        if(schemaVersion<7) {
            ensureColumn("users", "public_cover_data_url", "public_cover_data_url TEXT");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(7,?)","Capa personalizada do perfil público");
            schemaVersion=7;
        }
        if(schemaVersion<8) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS system_notifications (id TEXT PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL, created_by TEXT REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_system_notifications_created ON system_notifications(created_at DESC)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS user_notification_reads (notification_id TEXT NOT NULL REFERENCES system_notifications(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(notification_id,user_id))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_user_notification_reads_user ON user_notification_reads(user_id,notification_id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(8,?)","Notificações globais e leitura por usuário");
            schemaVersion=8;
        }
        if(schemaVersion<9) {
            ensureColumn("reel_sessions", "mode", "mode TEXT NOT NULL DEFAULT 'REEL'");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_id ON quiz_attempts(quiz_id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(9,?)","Modo adaptativo TryHard Reel e índice de acessos por quiz");
            schemaVersion=9;
        }
        if(schemaVersion<10) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS review_answers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, question_id TEXT NOT NULL, quiz_id TEXT NOT NULL, selected_option_id TEXT, is_correct INTEGER NOT NULL, answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_review_answers_user_question ON review_answers(user_id,question_id,is_correct)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS daily_challenge_completions (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, challenge_date TEXT NOT NULL, quiz_id TEXT NOT NULL, attempt_id TEXT NOT NULL UNIQUE REFERENCES quiz_attempts(id) ON DELETE CASCADE, bonus_xp INTEGER NOT NULL, completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,challenge_date))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_daily_challenge_completions_user_date ON daily_challenge_completions(user_id,challenge_date DESC)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(10,?)","Revisão de erros e desafios diários");
            schemaVersion=10;
        }
        if(schemaVersion<11) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS daily_challenge_assignments (challenge_date TEXT PRIMARY KEY, quiz_id TEXT NOT NULL)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(11,?)","Atribuição diária estável de quizzes");
            schemaVersion=11;
        }
        if(schemaVersion<12) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS learning_classes (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, access_code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS class_members (class_id TEXT NOT NULL REFERENCES learning_classes(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(class_id,user_id))");
            jdbc.execute("CREATE TABLE IF NOT EXISTS class_quizzes (class_id TEXT NOT NULL REFERENCES learning_classes(id) ON DELETE CASCADE, quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE, assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(class_id,quiz_id))");
            ensureColumn("quiz_attempts", "class_id", "class_id TEXT REFERENCES learning_classes(id) ON DELETE SET NULL");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_classes_owner_created ON learning_classes(owner_id,created_at DESC)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_class_members_user ON class_members(user_id,class_id)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_class_quizzes_class ON class_quizzes(class_id,assigned_at DESC)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_attempts_class_finished ON quiz_attempts(class_id,finished_at DESC)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(12,?)","Turmas, matrículas, quizzes atribuídos e tentativas vinculadas");
            schemaVersion=12;
        }
        if(schemaVersion<13) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS diagnostic_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, subject TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','COMPLETED')), started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, finished_at TEXT, total_questions INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS diagnostic_session_questions (session_id TEXT NOT NULL REFERENCES diagnostic_sessions(id) ON DELETE CASCADE, question_id TEXT NOT NULL, quiz_id TEXT NOT NULL, PRIMARY KEY(session_id,question_id))");
            jdbc.execute("CREATE TABLE IF NOT EXISTS diagnostic_answers (session_id TEXT NOT NULL, question_id TEXT NOT NULL, selected_option_id TEXT, is_correct INTEGER NOT NULL, answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(session_id,question_id), FOREIGN KEY(session_id,question_id) REFERENCES diagnostic_session_questions(session_id,question_id) ON DELETE CASCADE)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_diagnostic_sessions_user_started ON diagnostic_sessions(user_id,started_at DESC)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(13,?)","Avaliações diagnósticas independentes de nota e experiência");
            schemaVersion=13;
        }
        if(schemaVersion<14) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS leaderboard_seasons (id TEXT PRIMARY KEY, season_number INTEGER NOT NULL UNIQUE, start_at TEXT, end_at TEXT NOT NULL, archived_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, player_count INTEGER NOT NULL DEFAULT 0)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS leaderboard_season_players (season_id TEXT NOT NULL REFERENCES leaderboard_seasons(id) ON DELETE CASCADE, rank INTEGER NOT NULL, user_id TEXT NOT NULL, player_name TEXT NOT NULL, avatar_data_url TEXT, best_combo INTEGER NOT NULL, reel_sessions INTEGER NOT NULL, last_played_at TEXT, equipped_border TEXT NOT NULL, equipped_font TEXT NOT NULL, PRIMARY KEY(season_id,rank))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_leaderboard_seasons_number ON leaderboard_seasons(season_number DESC)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_leaderboard_season_players_user ON leaderboard_season_players(season_id,user_id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(14,?)","Histórico permanente de temporadas do Top 100 de jogadores");
            schemaVersion=14;
        }
        if(schemaVersion<15) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_rooms (id TEXT PRIMARY KEY, access_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, mode TEXT NOT NULL CHECK(mode IN ('QUIZ','TRAIL','REEL','TRYHARD')), quiz_ids TEXT NOT NULL DEFAULT '[]', categories TEXT NOT NULL DEFAULT '[]', question_limit INTEGER NOT NULL DEFAULT 10, status TEXT NOT NULL DEFAULT 'LOBBY' CHECK(status IN ('LOBBY','PLAYING','FINISHED')), question_number INTEGER NOT NULL DEFAULT 0, total_questions INTEGER NOT NULL DEFAULT 0, current_turn_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, minimum_players INTEGER NOT NULL DEFAULT 2)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_players (room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, player_name TEXT NOT NULL, avatar_data_url TEXT, order_index INTEGER NOT NULL, score INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, incorrect_count INTEGER NOT NULL DEFAULT 0, guardian_used INTEGER NOT NULL DEFAULT 0, seat_switch_used INTEGER NOT NULL DEFAULT 0, joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(room_id,user_id), UNIQUE(room_id,order_index))");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_questions (room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, sequence_no INTEGER NOT NULL, quiz_id TEXT NOT NULL, question_id TEXT NOT NULL, answered_by TEXT REFERENCES users(id) ON DELETE SET NULL, answer_status TEXT CHECK(answer_status IN ('CORRECT','INCORRECT','PROTECTED')), selected_option_id TEXT, answered_at TEXT, PRIMARY KEY(room_id,sequence_no), UNIQUE(room_id,question_id))");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_switch_requests (id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, requester_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACCEPTED','DECLINED')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_rooms_code_status ON group_rooms(access_code,status)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_room_players_order ON group_room_players(room_id,order_index)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_room_questions_sequence ON group_room_questions(room_id,sequence_no)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(15,?)","Salas colaborativas de aprendizagem com turnos, placar e poderes por jogador");
        }
        if(schemaVersion<16) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS forum_posts (id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, content TEXT NOT NULL CHECK(length(content) BETWEEN 2 AND 2000), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_forum_posts_created ON forum_posts(created_at DESC,id DESC)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_forum_posts_author_created ON forum_posts(author_id,created_at DESC,id DESC)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS content_reports_v16 (id TEXT PRIMARY KEY, target_type TEXT NOT NULL CHECK(target_type IN ('QUIZ','PLAYER','POST')), target_id TEXT NOT NULL, target_label TEXT NOT NULL, target_author_id TEXT, reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL, reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','RESOLVED','DISMISSED')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL, reviewed_at TEXT, resolution_note TEXT NOT NULL DEFAULT '')");
            jdbc.execute("INSERT OR IGNORE INTO content_reports_v16(id,target_type,target_id,target_label,target_author_id,reporter_id,reason,details,status,created_at,reviewed_by,reviewed_at,resolution_note) SELECT id,target_type,target_id,target_label,target_author_id,reporter_id,reason,details,status,created_at,reviewed_by,reviewed_at,resolution_note FROM content_reports");
            jdbc.execute("DROP TABLE content_reports");
            jdbc.execute("ALTER TABLE content_reports_v16 RENAME TO content_reports");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_content_reports_status_created ON content_reports(status,created_at DESC)");
            jdbc.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_content_reports_open_reporter_target ON content_reports(reporter_id,target_type,target_id) WHERE status='OPEN' AND reporter_id IS NOT NULL");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(16,?)","Fórum público por perfil e denúncias de postagens");
        }
        if(schemaVersion<17) {
            ensureColumn("quizzes","approval_status","approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK(approval_status IN ('APPROVED','PENDING','REJECTED'))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_quizzes_approval_created ON quizzes(approval_status,created_at DESC)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(17,?)","Aprovação administrativa opcional de quizzes criados por jogadores");
        }
        if(schemaVersion<18) {
            ensureColumn("group_rooms","competition_type","competition_type TEXT NOT NULL DEFAULT 'COOP' CHECK(competition_type IN ('COOP','DUEL','TEAMS'))");
            ensureColumn("group_room_players","team_no","team_no INTEGER NOT NULL DEFAULT 1 CHECK(team_no IN (1,2))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_room_players_team_order ON group_room_players(room_id,team_no,order_index)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(18,?)","Duelos entre jogadores e partidas entre equipes em salas de aprendizagem");
        }
        if(schemaVersion<19) {
            ensureColumn("group_room_players","guardian_active","guardian_active INTEGER NOT NULL DEFAULT 0");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_events (id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, player_name TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_room_events_created ON group_room_events(room_id,created_at,id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(19,?)","Uso manual do Anjo da Guarda e avisos para todos os jogadores da sala");
        }
        if(schemaVersion<20) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_messages (id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, author_name TEXT NOT NULL, content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 500), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_room_messages_created ON group_room_messages(room_id,created_at,id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(20,?)","Chat de texto persistente nas salas de aprendizagem");
        }
        if(schemaVersion<21) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS forum_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE, parent_comment_id TEXT REFERENCES forum_comments(id) ON DELETE CASCADE, author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, content TEXT NOT NULL CHECK(length(content) BETWEEN 2 AND 1000), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_forum_comments_post_created ON forum_comments(post_id,created_at,id)");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_forum_comments_parent ON forum_comments(parent_comment_id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(21,?)","Comentários e respostas encadeadas no fórum");
        }
        if(schemaVersion<22) {
            jdbc.execute("CREATE TABLE IF NOT EXISTS quiz_categories (id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(22,?)","Categorias de quizzes gerenciadas pela administração");
        }
        if(schemaVersion<23) {
            ensureColumn("group_rooms","minimum_players","minimum_players INTEGER NOT NULL DEFAULT 2");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(23,?)","Quantidade mínima de participantes configurável em salas de aprendizagem");
        }
        if(schemaVersion<24) {
            ensureColumn("group_room_messages","team_no","team_no INTEGER CHECK(team_no IN (1,2))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_room_messages_channel ON group_room_messages(room_id,team_no,created_at,id)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(24,?)","Chats gerais e privados por equipe nas salas de aprendizagem");
            schemaVersion=24;
        }
        if(schemaVersion<25) {
            migrateSqliteCompetitionTypes();
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(25,?)","Formato Todos x Todos em salas de aprendizagem");
        }
        if(schemaVersion<26) {
            ensureColumn("group_room_players","last_active_at","last_active_at TEXT");
            ensureColumn("group_room_players","response_time_ms","response_time_ms INTEGER NOT NULL DEFAULT 0");
            ensureColumn("group_room_questions","turn_started_at","turn_started_at TEXT");
            jdbc.update("UPDATE group_room_players SET last_active_at=? WHERE last_active_at IS NULL",java.time.Instant.now().toString());
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_kick_votes (room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, voter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(room_id,voter_user_id,target_user_id))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_kick_votes_target ON group_room_kick_votes(room_id,target_user_id)");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_match_results (id TEXT PRIMARY KEY, match_id TEXT NOT NULL, room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, match_number INTEGER NOT NULL, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, player_name TEXT NOT NULL, team_no INTEGER NOT NULL DEFAULT 1, score INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, incorrect_count INTEGER NOT NULL DEFAULT 0, response_time_ms INTEGER NOT NULL DEFAULT 0, finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(match_id,user_id), UNIQUE(room_id,match_number,user_id))");
            jdbc.execute("CREATE INDEX IF NOT EXISTS idx_group_match_results_room ON group_room_match_results(room_id,match_number,finished_at)");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(26,?)","Inatividade, votação para expulsar e histórico individual das partidas em grupo");
        }
        if(schemaVersion<27) {
            repairSqliteQuizText("quizzes","id",List.of("title","description","category","tag"));
            repairSqliteQuizText("questions","id",List.of("text","explanation"));
            repairSqliteQuizText("options","id",List.of("text"));
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(27,?)","Correção de texto de quizzes salvo com codificação UTF-8 incorreta");
        }
        if(schemaVersion<28) {
            ensureColumn("group_room_events","event_type","event_type TEXT NOT NULL DEFAULT 'NOTICE'");
            jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_player_skills (room_id TEXT NOT NULL REFERENCES group_rooms(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, skill_code TEXT NOT NULL, question_number INTEGER NOT NULL DEFAULT 0, consumed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(room_id,user_id,skill_code))");
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(28,?)","Dez habilidades de sala com efeitos, uso único e avisos sonoros sincronizados");
        }
        seedAdmin();
        seedQuizzesOnce();
        seedQuizCategories();
    }

    private boolean isMySql() {
        try {
            if(jdbc.getDataSource()==null)return false;
            try(java.sql.Connection connection=jdbc.getDataSource().getConnection()) { return connection.getMetaData().getDatabaseProductName().toLowerCase(java.util.Locale.ROOT).contains("mysql"); }
        }
        catch (java.sql.SQLException exception) { throw new IllegalStateException("Não foi possível identificar o banco de dados MySQL.",exception); }
    }

    private void initializeMySqlSchema() {
        if (jdbc.getDataSource()==null) throw new IllegalStateException("DataSource do MySQL não está configurado.");
        new ResourceDatabasePopulator(new ClassPathResource("schema-mysql.sql")).execute(jdbc.getDataSource());
        String reelCategoryCollation=jdbc.queryForObject("SELECT COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='reel_session_categories' AND COLUMN_NAME='category'",String.class);
        if(!"utf8mb4_unicode_ci".equalsIgnoreCase(reelCategoryCollation)) jdbc.execute("ALTER TABLE reel_session_categories MODIFY category VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL");
        ensureMySqlColumn("group_room_events","event_type","event_type VARCHAR(20) NOT NULL DEFAULT 'NOTICE'");
        jdbc.execute("CREATE TABLE IF NOT EXISTS group_room_player_skills (room_id VARCHAR(191) NOT NULL,user_id VARCHAR(191) NOT NULL,skill_code VARCHAR(40) NOT NULL,question_number INT NOT NULL DEFAULT 0,consumed TINYINT NOT NULL DEFAULT 0,PRIMARY KEY(room_id,user_id,skill_code),CONSTRAINT fk_group_player_skills_room FOREIGN KEY(room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,CONSTRAINT fk_group_player_skills_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB");
        Integer activeColumn=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='group_room_players' AND COLUMN_NAME='guardian_active'",Integer.class);
        if(activeColumn==null||activeColumn==0) jdbc.execute("ALTER TABLE group_room_players ADD COLUMN guardian_active TINYINT NOT NULL DEFAULT 0 AFTER guardian_used");
        Integer minimumPlayersColumn=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='group_rooms' AND COLUMN_NAME='minimum_players'",Integer.class);
        if(minimumPlayersColumn==null||minimumPlayersColumn==0) jdbc.execute("ALTER TABLE group_rooms ADD COLUMN minimum_players INT NOT NULL DEFAULT 2 AFTER competition_type");
        Integer messageTeamColumn=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='group_room_messages' AND COLUMN_NAME='team_no'",Integer.class);
        if(messageTeamColumn==null||messageTeamColumn==0) jdbc.execute("ALTER TABLE group_room_messages ADD COLUMN team_no TINYINT NULL DEFAULT NULL AFTER content");
        ensureMySqlColumn("group_room_players","last_active_at","last_active_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)");
        ensureMySqlColumn("group_room_players","response_time_ms","response_time_ms BIGINT NOT NULL DEFAULT 0");
        ensureMySqlColumn("group_room_questions","turn_started_at","turn_started_at DATETIME(3) NULL");
        Integer encodingMigration=jdbc.queryForObject("SELECT COUNT(*) FROM schema_migrations WHERE version=27",Integer.class);
        if(encodingMigration==null||encodingMigration==0) {
            jdbc.execute("ALTER TABLE quizzes MODIFY title VARCHAR(180) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, MODIFY description TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, MODIFY category VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, MODIFY tag VARCHAR(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL");
            jdbc.execute("ALTER TABLE questions MODIFY text TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, MODIFY explanation TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL");
            jdbc.execute("ALTER TABLE options MODIFY text TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL");
            repairMySqlQuizText("quizzes",List.of("title","description","category","tag"));
            repairMySqlQuizText("questions",List.of("text","explanation"));
            repairMySqlQuizText("options",List.of("text"));
            jdbc.update("INSERT INTO schema_migrations(version,description) VALUES(27,?)","Correção de texto de quizzes salvo com codificação UTF-8 incorreta");
        }
        Integer channelIndex=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='group_room_messages' AND INDEX_NAME='idx_group_room_messages_channel'",Integer.class);
        if(channelIndex==null||channelIndex==0) jdbc.execute("CREATE INDEX idx_group_room_messages_channel ON group_room_messages(room_id,team_no,created_at,id)");
        jdbc.execute("ALTER TABLE group_rooms MODIFY competition_type VARCHAR(16) NOT NULL DEFAULT 'COOP'");
        List<String> competitionChecks=jdbc.queryForList("SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='group_rooms' AND CONSTRAINT_TYPE='CHECK'",String.class);
        for(String constraint:competitionChecks) {
            String definition=jdbc.queryForObject("SELECT CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME=?",String.class,constraint);
            if(definition!=null&&definition.contains("competition_type")) jdbc.execute("ALTER TABLE group_rooms DROP CHECK `"+constraint.replace("`","``")+"`");
        }
        jdbc.execute("ALTER TABLE group_rooms ADD CONSTRAINT chk_group_rooms_competition_type CHECK (competition_type IN ('COOP','DUEL','TEAMS','FREE_FOR_ALL'))");
        jdbc.update("INSERT IGNORE INTO schema_migrations(version,description) VALUES(23,?)","Quantidade mínima de participantes configurável em salas de aprendizagem");
        jdbc.update("INSERT IGNORE INTO schema_migrations(version,description) VALUES(24,?)","Chats gerais e privados por equipe nas salas de aprendizagem");
        jdbc.update("INSERT IGNORE INTO schema_migrations(version,description) VALUES(25,?)","Formato Todos x Todos em salas de aprendizagem");
        jdbc.update("INSERT IGNORE INTO schema_migrations(version,description) VALUES(26,?)","Inatividade, votação para expulsar e histórico individual das partidas em grupo");
        jdbc.update("INSERT IGNORE INTO schema_migrations(version,description) VALUES(28,?)","Dez habilidades de sala com efeitos, uso único e avisos sonoros sincronizados");
    }

    private void ensureMySqlColumn(String table,String column,String definition) {
        Integer count=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?",Integer.class,table,column);
        if(count==null||count==0) jdbc.execute("ALTER TABLE `"+table+"` ADD COLUMN "+definition);
    }

    private void repairMySqlQuizText(String table,List<String> columns) {
        for(String column:columns) {
            List<Map<String,Object>> rows=jdbc.query("SELECT `id`,`"+column+"` FROM `"+table+"` WHERE `"+column+"` LIKE ? OR `"+column+"` LIKE ?",
                (rs,n)->Map.of("id",rs.getString("id"),"value",rs.getString(column)),"%Ã%","%Â%");
            for(Map<String,Object> row:rows) {
                Object raw=row.get("value");if(!(raw instanceof String value)||value.isEmpty())continue;
                if(value.chars().anyMatch(character->character>255))continue;
                String repaired=new String(value.getBytes(java.nio.charset.StandardCharsets.ISO_8859_1),java.nio.charset.StandardCharsets.UTF_8);
                if(repaired.indexOf('\uFFFD')<0&&countMojibakeMarkers(repaired)<countMojibakeMarkers(value)) jdbc.update("UPDATE `"+table+"` SET `"+column+"`=? WHERE `id`=?",repaired,row.get("id"));
            }
        }
    }

    private void repairSqliteQuizText(String table,String idColumn,List<String> columns) {
        for(String column:columns) {
            List<Map<String,Object>> rows=jdbc.queryForList("SELECT `"+idColumn+"`,`"+column+"` FROM `"+table+"` WHERE `"+column+"` LIKE '%Ã%' OR `"+column+"` LIKE '%Â%'");
            for(Map<String,Object> row:rows) {
                String value=String.valueOf(row.get(column));
                String repaired=new String(value.getBytes(java.nio.charset.StandardCharsets.ISO_8859_1),java.nio.charset.StandardCharsets.UTF_8);
                if(repaired.indexOf('\uFFFD')<0&&repaired.length()>0&&countMojibakeMarkers(repaired)<countMojibakeMarkers(value)) jdbc.update("UPDATE `"+table+"` SET `"+column+"`=? WHERE `"+idColumn+"`=?",repaired,row.get(idColumn));
            }
        }
    }

    private int countMojibakeMarkers(String value) { return (int)value.chars().filter(character->character=='Ã'||character=='Â').count(); }

    private void seedInstitutionQuizzes() {
        new ResourceDatabasePopulator(new ClassPathResource("seed-institution-quizzes.sql"))
            .execute(jdbc.getDataSource());
    }

    private void migrateSqliteCompetitionTypes() {
        try(java.sql.Connection connection=jdbc.getDataSource().getConnection()) {
            try(java.sql.Statement statement=connection.createStatement()) { statement.execute("PRAGMA foreign_keys=OFF"); }
            connection.setAutoCommit(false);
            try(java.sql.Statement statement=connection.createStatement()) {
                statement.execute("CREATE TABLE group_rooms_v25 (id TEXT PRIMARY KEY, access_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, mode TEXT NOT NULL CHECK(mode IN ('QUIZ','TRAIL','REEL','TRYHARD')), quiz_ids TEXT NOT NULL DEFAULT '[]', categories TEXT NOT NULL DEFAULT '[]', question_limit INTEGER NOT NULL DEFAULT 10, status TEXT NOT NULL DEFAULT 'LOBBY' CHECK(status IN ('LOBBY','PLAYING','FINISHED')), question_number INTEGER NOT NULL DEFAULT 0, total_questions INTEGER NOT NULL DEFAULT 0, current_turn_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, minimum_players INTEGER NOT NULL DEFAULT 2, competition_type TEXT NOT NULL DEFAULT 'COOP' CHECK(competition_type IN ('COOP','DUEL','TEAMS','FREE_FOR_ALL'))) ");
                statement.execute("INSERT INTO group_rooms_v25(id,access_code,name,host_user_id,mode,quiz_ids,categories,question_limit,status,question_number,total_questions,current_turn_order,created_at,minimum_players,competition_type) SELECT id,access_code,name,host_user_id,mode,quiz_ids,categories,question_limit,status,question_number,total_questions,current_turn_order,created_at,minimum_players,competition_type FROM group_rooms");
                statement.execute("DROP TABLE group_rooms");
                statement.execute("ALTER TABLE group_rooms_v25 RENAME TO group_rooms");
                statement.execute("CREATE INDEX IF NOT EXISTS idx_group_rooms_code_status ON group_rooms(access_code,status)");
            }
            connection.commit();
            try(java.sql.Statement statement=connection.createStatement()) { statement.execute("PRAGMA foreign_keys=ON"); }
        } catch(java.sql.SQLException exception) {
            throw new IllegalStateException("Não foi possível migrar os formatos das salas.",exception);
        }
    }

    private void seedQuizCategories() {
        List<String> categoryNames=jdbc.query("SELECT DISTINCT TRIM(category) FROM quizzes WHERE category IS NOT NULL AND TRIM(category)<>''",(rs,n)->rs.getString(1));
        for(String name:categoryNames) {
            Integer exists=jdbc.queryForObject("SELECT COUNT(*) FROM quiz_categories WHERE lower(name)=lower(?)",Integer.class,name);
            if(exists==null||exists==0) jdbc.update("INSERT INTO quiz_categories(id,name,active) VALUES(?,?,1)",UUID.randomUUID().toString(),name);
        }
    }

    /** Initial numbered migration. Existing databases are upgraded safely because every create is idempotent. */
    private void applyMigrationV1() {
        jdbc.execute("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('ADMIN','USER')), experience INTEGER NOT NULL DEFAULT 0, equipped_border TEXT NOT NULL DEFAULT 'border-level-1', equipped_font TEXT NOT NULL DEFAULT 'font-default', token_version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        ensureColumn("users", "experience", "experience INTEGER NOT NULL DEFAULT 0");
        ensureColumn("users", "equipped_border", "equipped_border TEXT NOT NULL DEFAULT 'border-level-1'");
        ensureColumn("users", "equipped_font", "equipped_font TEXT NOT NULL DEFAULT 'font-default'");
        ensureColumn("users", "token_version", "token_version INTEGER NOT NULL DEFAULT 0");
        jdbc.execute("CREATE TABLE IF NOT EXISTS quizzes (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, difficulty TEXT NOT NULL, time_per_question INTEGER NOT NULL, color TEXT NOT NULL, tag TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 1, author_id TEXT REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        if (jdbc.queryForList("PRAGMA table_info(quizzes)").stream().noneMatch(column -> "author_id".equalsIgnoreCase(String.valueOf(column.get("name"))))) jdbc.execute("ALTER TABLE quizzes ADD COLUMN author_id TEXT REFERENCES users(id)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS questions (id TEXT PRIMARY KEY, quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE, text TEXT NOT NULL, explanation TEXT NOT NULL, order_index INTEGER NOT NULL)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS options (id TEXT PRIMARY KEY, question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE, text TEXT NOT NULL, is_correct INTEGER NOT NULL, order_index INTEGER NOT NULL)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS quiz_attempts (id TEXT PRIMARY KEY, quiz_id TEXT NOT NULL REFERENCES quizzes(id), quiz_title TEXT NOT NULL, user_id TEXT REFERENCES users(id), started_at TEXT NOT NULL, finished_at TEXT, total_score INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, total_questions INTEGER NOT NULL, time_spent_seconds INTEGER NOT NULL DEFAULT 0)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS attempt_answers (id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE, question_id TEXT NOT NULL, selected_option_id TEXT, question_text TEXT NOT NULL, selected_answer TEXT, correct_answer TEXT NOT NULL, explanation TEXT NOT NULL, is_correct INTEGER NOT NULL, points_awarded INTEGER NOT NULL, time_taken_seconds INTEGER NOT NULL)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS app_metadata (`key` TEXT PRIMARY KEY, `value` TEXT NOT NULL)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS user_favorites (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(user_id,quiz_id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS audit_logs (id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id) ON DELETE SET NULL, actor_role TEXT NOT NULL, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, details TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created ON audit_logs(actor_id, created_at DESC)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS reel_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','FINISHED')), started_at TEXT NOT NULL, finished_at TEXT, total_questions INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, incorrect_count INTEGER NOT NULL DEFAULT 0, current_combo INTEGER NOT NULL DEFAULT 0, best_combo INTEGER NOT NULL DEFAULT 0, total_experience INTEGER NOT NULL DEFAULT 0, current_question_id TEXT, last_question_id TEXT)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_reel_sessions_user_started ON reel_sessions(user_id, started_at DESC)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS reel_session_categories (session_id TEXT NOT NULL REFERENCES reel_sessions(id) ON DELETE CASCADE, category TEXT NOT NULL, PRIMARY KEY(session_id,category))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS reel_answers (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES reel_sessions(id) ON DELETE CASCADE, quiz_id TEXT NOT NULL, question_id TEXT NOT NULL, question_text TEXT NOT NULL, selected_option_id TEXT, selected_answer TEXT, correct_answer TEXT NOT NULL, explanation TEXT NOT NULL DEFAULT '', is_correct INTEGER NOT NULL, combo_after INTEGER NOT NULL, xp_awarded INTEGER NOT NULL, time_taken_seconds INTEGER NOT NULL, answered_at TEXT NOT NULL)");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_reel_answers_session ON reel_answers(session_id, answered_at)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS experience_events (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, event_type TEXT NOT NULL, source_id TEXT NOT NULL, reel_session_id TEXT REFERENCES reel_sessions(id) ON DELETE SET NULL, amount INTEGER NOT NULL CHECK(amount >= 0), created_at TEXT NOT NULL, UNIQUE(event_type,source_id))");
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_experience_events_user_created ON experience_events(user_id, created_at DESC)");
    }

    /** Backfill per-question activity so the admin audit includes answers created before this release. */
    private void applyMigrationV2() {
        jdbc.update("""
            INSERT INTO audit_logs(id,actor_id,actor_role,action,resource_type,resource_id,details,created_at)
            SELECT lower(hex(randomblob(16))),a.user_id,COALESCE(u.role,'GUEST'),
                CASE WHEN answer.is_correct<>0 THEN 'QUIZ_ANSWER_CORRECT' ELSE 'QUIZ_ANSWER_INCORRECT' END,
                'QUESTION',answer.question_id,
                'attemptId='||a.id||';questionId='||answer.question_id||';quizId='||a.quiz_id,
                COALESCE(a.finished_at,a.started_at,CURRENT_TIMESTAMP)
            FROM attempt_answers answer
            JOIN quiz_attempts a ON a.id=answer.attempt_id
            LEFT JOIN users u ON u.id=a.user_id
            WHERE NOT EXISTS (
                SELECT 1 FROM audit_logs existing
                WHERE existing.resource_id=answer.question_id
                  AND existing.action IN ('QUIZ_ANSWER_CORRECT','QUIZ_ANSWER_INCORRECT')
                  AND existing.details LIKE 'attemptId='||a.id||';questionId='||answer.question_id||';%'
            )
            """);
        jdbc.update("""
            INSERT INTO audit_logs(id,actor_id,actor_role,action,resource_type,resource_id,details,created_at)
            SELECT lower(hex(randomblob(16))),reel_session.user_id,account.role,
                CASE WHEN answer.is_correct<>0 THEN 'REEL_ANSWER_CORRECT' ELSE 'REEL_ANSWER_INCORRECT' END,
                'QUESTION',answer.question_id,
                'reelAnswerId='||answer.id||';sessionId='||answer.session_id||';quizId='||answer.quiz_id||';xp='||answer.xp_awarded||';combo='||answer.combo_after,
                answer.answered_at
            FROM reel_answers answer
            JOIN reel_sessions reel_session ON reel_session.id=answer.session_id
            JOIN users account ON account.id=reel_session.user_id
            WHERE NOT EXISTS (
                SELECT 1 FROM audit_logs existing
                WHERE existing.resource_id=answer.question_id
                  AND existing.action IN ('REEL_ANSWER_CORRECT','REEL_ANSWER_INCORRECT')
                  AND existing.details LIKE 'reelAnswerId='||answer.id||';%'
            )
            """);
    }

    private void ensureColumn(String table, String name, String definition) {
        boolean exists = jdbc.queryForList("PRAGMA table_info(" + table + ")").stream()
            .anyMatch(column -> name.equalsIgnoreCase(String.valueOf(column.get("name"))));
        if (!exists) jdbc.execute("ALTER TABLE " + table + " ADD COLUMN " + definition);
    }

    private void seedAdmin() {
        String email = System.getenv("QUIZ_ADMIN_EMAIL");
        String password = System.getenv("QUIZ_ADMIN_PASSWORD");
        if (email == null || email.isBlank() || password == null || password.length() < 12) return;
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email.trim().toLowerCase());
        if (count == 0) jdbc.update("INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)", UUID.randomUUID().toString(), "Administrador", email.trim().toLowerCase(), passwords.encode(password), "ADMIN");
    }

    private void seedQuizzesOnce() {
        Integer initialized = jdbc.queryForObject("SELECT COUNT(*) FROM app_metadata WHERE `key`='sample_quizzes_seeded'", Integer.class);
        if (initialized != 0) return;
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM quizzes", Integer.class);
        if (count != 0) { jdbc.update("INSERT INTO app_metadata(`key`,`value`) VALUES('sample_quizzes_seeded','existing')"); return; }
        List<SeedQuiz> quizzes = List.of(
            new SeedQuiz("space","Uma viagem pelo espaço","Planetas, estrelas e curiosidades para explorar outra galáxia.","Ciência","Médio",20,"lavender","MAIS JOGADO",List.of(
                q("Qual é o maior planeta do Sistema Solar?","Júpiter é tão grande que todos os outros planetas caberiam dentro dele.","Saturno","Júpiter*","Netuno","Terra"),
                q("Qual planeta é conhecido como planeta vermelho?","O óxido de ferro na superfície dá a Marte sua cor avermelhada.","Vênus","Mercúrio","Marte*","Urano"),
                q("Quanto tempo a luz do Sol leva para chegar à Terra?","A luz solar leva cerca de 8 minutos e 20 segundos.","8 minutos*","8 segundos","1 hora","24 minutos"),
                q("Qual é a estrela mais próxima da Terra?","O Sol é a estrela mais próxima da Terra.","Sirius","Proxima Centauri","Sol*","Vega"),
                q("Como se chama a galáxia onde está o Sistema Solar?","Nosso Sistema Solar está em um dos braços espirais da Via Láctea.","Andrômeda","Via Láctea*","Olho Negro","Redemoinho"))),
            new SeedQuiz("brasil","Brasil de norte a sul","Cultura e paisagens brasileiras.","Geografia","Fácil",25,"peach","PARA COMEÇAR",List.of(
                q("Qual é o maior estado brasileiro em área?","O Amazonas ocupa cerca de 1,56 milhão de km².","Bahia","Mato Grosso","Amazonas*","Pará"),
                q("Qual cidade é conhecida como Cidade Maravilhosa?","O apelido do Rio de Janeiro ficou famoso por suas paisagens naturais.","Salvador","Rio de Janeiro*","Recife","Florianópolis"),
                q("Quantas regiões o Brasil tem?","O IBGE divide o Brasil em cinco grandes regiões.","3","4","5*","6"),
                q("Qual é o bioma predominante no Centro-Oeste?","O Cerrado ocupa grande parte do Centro-Oeste brasileiro.","Cerrado*","Caatinga","Pampa","Mata Atlântica"),
                q("Qual oceano banha o litoral brasileiro?","A costa brasileira é banhada pelo Oceano Atlântico.","Pacífico","Índico","Atlântico*","Ártico"))),
            new SeedQuiz("arte","Arte que conta histórias","Artistas e obras que mudaram o jeito de ver o mundo.","Arte & cultura","Médio",20,"mint","CULTURA",List.of(
                q("Quem pintou a Mona Lisa?","Leonardo da Vinci pintou a Mona Lisa no início do século XVI.","Michelangelo","Leonardo da Vinci*","Rafael","Caravaggio"),
                q("Em que cidade fica o Museu do Louvre?","O Louvre fica em Paris.","Roma","Madri","Paris*","Viena"),
                q("Qual movimento artístico é associado a Claude Monet?","Monet foi um dos principais nomes do Impressionismo.","Cubismo","Impressionismo*","Surrealismo","Barroco"),
                q("Quem esculpiu a estátua David?","Michelangelo esculpiu seu David entre 1501 e 1504.","Donatello","Bernini","Michelangelo*","Rodin"),
                q("Em qual país nasceu Frida Kahlo?","Frida Kahlo nasceu na Cidade do México.","Espanha","México*","Argentina","Chile"))),
            new SeedQuiz("natureza","Mistérios da natureza","Uma aventura pelo mundo animal e seus superpoderes.","Ciência","Difícil",18,"sky","DESAFIO",List.of(
                q("Qual animal tem três corações?","Dois corações bombeiam sangue para as brânquias e um para o resto do corpo.","Polvo*","Golfinho","Tubarão","Cavalo-marinho"),
                q("Qual é o animal terrestre mais rápido?","O guepardo pode ultrapassar 100 km/h em corridas curtas.","Leão","Guepardo*","Antílope","Cavalo"),
                q("Como as abelhas indicam onde há alimento?","A dança comunica a direção e a distância do alimento.","Por sons","Por uma dança*","Por cores","Por cheiros"),
                q("Qual é o maior animal do planeta?","A baleia-azul pode ultrapassar 30 metros.","Elefante-africano","Tubarão-baleia","Baleia-azul*","Lula-gigante"),
                q("Qual destes mamíferos põe ovos?","O ornitorrinco é um mamífero monotremado.","Ornitorrinco*","Coala","Lontra","Capivara"))),
            new SeedQuiz("literatura","Livros para a vida toda","Autores e histórias que atravessam gerações.","Literatura","Fácil",25,"yellow","CLÁSSICO",List.of(
                q("Quem escreveu O Pequeno Príncipe?","O escritor francês publicou a obra em 1943.","Jules Verne","Antoine de Saint-Exupéry*","Victor Hugo","Albert Camus"),
                q("Qual é o sobrenome da família de Capitu?","Capitu é personagem de Dom Casmurro, de Machado de Assis.","Assis","Mendonça","Santiago*","Albuquerque"),
                q("Quem criou Sherlock Holmes?","Arthur Conan Doyle apresentou Holmes em 1887.","Agatha Christie","Arthur Conan Doyle*","Edgar Allan Poe","Charles Dickens"),
                q("Em que escola Harry Potter estuda?","Hogwarts é a escola de magia da saga.","Beauxbatons","Durmstrang","Hogwarts*","Ilvermorny"),
                q("Quem escreveu A Hora da Estrela?","O romance de Clarice Lispector foi publicado em 1977.","Clarice Lispector*","Cecília Meireles","Lygia Fagundes Telles","Rachel de Queiroz"))),
            new SeedQuiz("tecnologia","O futuro é agora","Invenções que transformam o nosso dia a dia.","Tecnologia","Médio",20,"rose","EM ALTA",List.of(
                q("O que significa a sigla www?","World Wide Web é o sistema de páginas acessadas pela internet.","World Wide Web*","Wide World Window","Web World Wire","World Web Window"),
                q("Quem é conhecido como pai da computação?","Alan Turing lançou bases teóricas da computação.","Alan Turing*","Bill Gates","Steve Jobs","Tim Berners-Lee"),
                q("Qual linguagem é usada para estilizar páginas web?","CSS controla a apresentação visual de documentos HTML.","Python","CSS*","SQL","C++"),
                q("O que é um algoritmo?","Uma sequência definida de passos para resolver um problema.","Uma tela","Um conjunto de instruções*","Um computador","Uma rede social"),
                q("Qual foi um dos primeiros computadores eletrônicos de uso geral?","O ENIAC foi apresentado em 1946.","ENIAC*","Macintosh","IBM PC","Cray-1")))
        );
        for (SeedQuiz quiz : quizzes) {
            jdbc.update("INSERT INTO quizzes(id,title,description,category,difficulty,time_per_question,color,tag,published) VALUES(?,?,?,?,?,?,?,?,1)", quiz.id,quiz.title,quiz.description,quiz.category,quiz.difficulty,quiz.time,quiz.color,quiz.tag);
            for (int qi=0; qi<quiz.questions.size(); qi++) {
                SeedQuestion question=quiz.questions.get(qi); String questionId=quiz.id+"-q"+(qi+1);
                jdbc.update("INSERT INTO questions(id,quiz_id,text,explanation,order_index) VALUES(?,?,?,?,?)",questionId,quiz.id,question.text,question.explanation,qi);
                for(int oi=0;oi<question.answers.size();oi++) { String value=question.answers.get(oi); boolean correct=value.endsWith("*"); jdbc.update("INSERT INTO options(id,question_id,text,is_correct,order_index) VALUES(?,?,?,?,?)",questionId+"-"+oi,questionId,correct?value.substring(0,value.length()-1):value,correct?1:0,oi); }
            }
        }
        jdbc.update("INSERT INTO app_metadata(`key`,`value`) VALUES('sample_quizzes_seeded','v1')");
    }

    private SeedQuestion q(String text,String explanation,String... answers) { return new SeedQuestion(text,explanation,List.of(answers)); }
    private record SeedQuiz(String id,String title,String description,String category,String difficulty,int time,String color,String tag,List<SeedQuestion> questions) {}
    private record SeedQuestion(String text,String explanation,List<String> answers) {}
}


