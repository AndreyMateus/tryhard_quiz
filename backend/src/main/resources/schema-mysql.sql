CREATE TABLE IF NOT EXISTS schema_migrations (
  version INT NOT NULL PRIMARY KEY,
  description VARCHAR(255) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(10) NOT NULL CHECK (role IN ('ADMIN','USER')),
  experience INT NOT NULL DEFAULT 0,
  equipped_border VARCHAR(40) NOT NULL DEFAULT 'border-level-1',
  equipped_font VARCHAR(40) NOT NULL DEFAULT 'font-default',
  token_version INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  avatar_data_url MEDIUMTEXT,
  public_bio VARCHAR(220) NOT NULL DEFAULT '',
  instagram_url VARCHAR(250) NOT NULL DEFAULT '',
  youtube_url VARCHAR(250) NOT NULL DEFAULT '',
  twitch_url VARCHAR(250) NOT NULL DEFAULT '',
  public_cover_data_url MEDIUMTEXT
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quizzes (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  category VARCHAR(80) NOT NULL,
  difficulty VARCHAR(40) NOT NULL,
  time_per_question INT NOT NULL,
  color VARCHAR(40) NOT NULL,
  tag VARCHAR(60) NOT NULL,
  published TINYINT NOT NULL DEFAULT 1,
  author_id VARCHAR(191),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  cover_data_url MEDIUMTEXT,
  approval_status VARCHAR(12) NOT NULL DEFAULT 'APPROVED' CHECK (approval_status IN ('APPROVED','PENDING','REJECTED')),
  CONSTRAINT fk_quizzes_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_quizzes_published_category (published,category),
  INDEX idx_quizzes_author_created (author_id,created_at)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_categories (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  active TINYINT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO quiz_categories(id,name,active)
SELECT UUID(),category,1 FROM (SELECT DISTINCT TRIM(category) category FROM quizzes WHERE TRIM(category)<>'') existing_categories;

CREATE TABLE IF NOT EXISTS questions (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  quiz_id VARCHAR(191) NOT NULL,
  text TEXT NOT NULL,
  explanation TEXT NOT NULL,
  order_index INT NOT NULL,
  CONSTRAINT fk_questions_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  INDEX idx_questions_quiz_order (quiz_id,order_index)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS options (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  question_id VARCHAR(191) NOT NULL,
  text TEXT NOT NULL,
  is_correct TINYINT NOT NULL,
  order_index INT NOT NULL,
  CONSTRAINT fk_options_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  INDEX idx_options_question_order (question_id,order_index)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS learning_classes (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  owner_id VARCHAR(191) NOT NULL,
  name VARCHAR(80) NOT NULL,
  access_code VARCHAR(20) NOT NULL UNIQUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_classes_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_classes_owner_created (owner_id,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  quiz_id VARCHAR(191) NOT NULL,
  quiz_title VARCHAR(180) NOT NULL,
  user_id VARCHAR(191),
  started_at DATETIME(3) NOT NULL,
  finished_at DATETIME(3),
  total_score INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  total_questions INT NOT NULL,
  time_spent_seconds INT NOT NULL DEFAULT 0,
  class_id VARCHAR(191),
  CONSTRAINT fk_attempt_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id),
  CONSTRAINT fk_attempt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_attempt_class FOREIGN KEY (class_id) REFERENCES learning_classes(id) ON DELETE SET NULL,
  INDEX idx_quiz_attempts_quiz_id (quiz_id),
  INDEX idx_attempts_user_finished (user_id,finished_at),
  INDEX idx_attempts_class_finished (class_id,finished_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS attempt_answers (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  attempt_id VARCHAR(191) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  selected_option_id VARCHAR(191),
  question_text TEXT NOT NULL,
  selected_answer TEXT,
  correct_answer TEXT NOT NULL,
  explanation TEXT NOT NULL,
  is_correct TINYINT NOT NULL,
  points_awarded INT NOT NULL,
  time_taken_seconds INT NOT NULL,
  CONSTRAINT fk_attempt_answers_attempt FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  INDEX idx_attempt_answers_attempt (attempt_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS app_metadata (
  `key` VARCHAR(100) NOT NULL PRIMARY KEY,
  `value` MEDIUMTEXT NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id,quiz_id),
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_favorites_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  INDEX idx_favorites_quiz (quiz_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  actor_id VARCHAR(191),
  actor_role VARCHAR(10) NOT NULL,
  action VARCHAR(80) NOT NULL,
  resource_type VARCHAR(40) NOT NULL,
  resource_id VARCHAR(191),
  details VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_audit_logs_actor_created (actor_id,created_at),
  INDEX idx_audit_logs_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reel_sessions (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','FINISHED')),
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME(3),
  total_questions INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  incorrect_count INT NOT NULL DEFAULT 0,
  current_combo INT NOT NULL DEFAULT 0,
  best_combo INT NOT NULL DEFAULT 0,
  total_experience INT NOT NULL DEFAULT 0,
  current_question_id VARCHAR(191),
  last_question_id VARCHAR(191),
  mode VARCHAR(12) NOT NULL DEFAULT 'REEL',
  CONSTRAINT fk_reel_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_reel_sessions_user_started (user_id,started_at),
  INDEX idx_reel_sessions_status_started (status,started_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reel_session_categories (
  session_id VARCHAR(191) NOT NULL,
  category VARCHAR(80) NOT NULL,
  PRIMARY KEY (session_id,category),
  CONSTRAINT fk_reel_categories_session FOREIGN KEY (session_id) REFERENCES reel_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reel_answers (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  session_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  question_text TEXT NOT NULL,
  selected_option_id VARCHAR(191),
  selected_answer TEXT,
  correct_answer TEXT NOT NULL,
  explanation VARCHAR(4000) NOT NULL DEFAULT '',
  is_correct TINYINT NOT NULL,
  combo_after INT NOT NULL,
  xp_awarded INT NOT NULL,
  time_taken_seconds INT NOT NULL,
  answered_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_reel_answers_session FOREIGN KEY (session_id) REFERENCES reel_sessions(id) ON DELETE CASCADE,
  INDEX idx_reel_answers_session (session_id,answered_at),
  INDEX idx_reel_answers_question (question_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS experience_events (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  event_type VARCHAR(40) NOT NULL,
  source_id VARCHAR(191) NOT NULL,
  reel_session_id VARCHAR(191),
  amount INT NOT NULL CHECK (amount >= 0),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_experience_event_source (event_type,source_id),
  CONSTRAINT fk_experience_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_experience_reel FOREIGN KEY (reel_session_id) REFERENCES reel_sessions(id) ON DELETE SET NULL,
  INDEX idx_experience_events_user_created (user_id,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS content_reports (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  target_type VARCHAR(10) NOT NULL CHECK (target_type IN ('QUIZ','PLAYER','POST')),
  target_id VARCHAR(191) NOT NULL,
  target_label VARCHAR(180) NOT NULL,
  target_author_id VARCHAR(191),
  reporter_id VARCHAR(191),
  reason VARCHAR(60) NOT NULL,
  details VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(12) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','DISMISSED')),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  reviewed_by VARCHAR(191),
  reviewed_at DATETIME(3),
  resolution_note VARCHAR(500) NOT NULL DEFAULT '',
  open_reporter_id VARCHAR(191) GENERATED ALWAYS AS (CASE WHEN status='OPEN' THEN reporter_id ELSE NULL END) STORED,
  -- MySQL rejects this FK together with the generated open_reporter_id column.
  -- Reporter IDs are authenticated by the API and retained as report history.
  CONSTRAINT fk_report_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE KEY uq_open_reporter_target (open_reporter_id,target_type,target_id),
  INDEX idx_content_reports_status_created (status,created_at),
  INDEX idx_content_reports_target (target_type,target_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS system_notifications (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  message TEXT NOT NULL,
  created_by VARCHAR(191),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_notifications_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_system_notifications_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_notification_reads (
  notification_id VARCHAR(191) NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  read_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (notification_id,user_id),
  CONSTRAINT fk_notification_reads_notification FOREIGN KEY (notification_id) REFERENCES system_notifications(id) ON DELETE CASCADE,
  CONSTRAINT fk_notification_reads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_notification_reads_user (user_id,notification_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS review_answers (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  selected_option_id VARCHAR(191),
  is_correct TINYINT NOT NULL,
  answered_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_review_answers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_review_answers_user_question (user_id,question_id,is_correct)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS daily_challenge_completions (
  user_id VARCHAR(191) NOT NULL,
  challenge_date DATE NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  attempt_id VARCHAR(191) NOT NULL UNIQUE,
  bonus_xp INT NOT NULL,
  completed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id,challenge_date),
  CONSTRAINT fk_daily_completion_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_daily_completion_attempt FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE,
  INDEX idx_daily_challenge_completions_user_date (user_id,challenge_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS daily_challenge_assignments (
  challenge_date DATE NOT NULL PRIMARY KEY,
  quiz_id VARCHAR(191) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS class_members (
  class_id VARCHAR(191) NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  joined_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (class_id,user_id),
  CONSTRAINT fk_class_members_class FOREIGN KEY (class_id) REFERENCES learning_classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_class_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_class_members_user (user_id,class_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS class_quizzes (
  class_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (class_id,quiz_id),
  CONSTRAINT fk_class_quizzes_class FOREIGN KEY (class_id) REFERENCES learning_classes(id) ON DELETE CASCADE,
  CONSTRAINT fk_class_quizzes_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  INDEX idx_class_quizzes_class (class_id,assigned_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS diagnostic_sessions (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  user_id VARCHAR(191) NOT NULL,
  subject VARCHAR(80) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','COMPLETED')),
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  finished_at DATETIME(3),
  total_questions INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_diagnostic_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_diagnostic_sessions_user_started (user_id,started_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS diagnostic_session_questions (
  session_id VARCHAR(191) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  PRIMARY KEY (session_id,question_id),
  CONSTRAINT fk_diagnostic_questions_session FOREIGN KEY (session_id) REFERENCES diagnostic_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS diagnostic_answers (
  session_id VARCHAR(191) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  selected_option_id VARCHAR(191),
  is_correct TINYINT NOT NULL,
  answered_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (session_id,question_id),
  CONSTRAINT fk_diagnostic_answers_question FOREIGN KEY (session_id,question_id) REFERENCES diagnostic_session_questions(session_id,question_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS leaderboard_seasons (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  season_number INT NOT NULL UNIQUE,
  start_at DATETIME(3),
  end_at DATETIME(3) NOT NULL,
  archived_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  player_count INT NOT NULL DEFAULT 0,
  INDEX idx_leaderboard_seasons_number (season_number)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS leaderboard_season_players (
  season_id VARCHAR(191) NOT NULL,
  `rank` INT NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  player_name VARCHAR(80) NOT NULL,
  avatar_data_url MEDIUMTEXT,
  best_combo INT NOT NULL,
  reel_sessions INT NOT NULL,
  last_played_at DATETIME(3),
  equipped_border VARCHAR(40) NOT NULL,
  equipped_font VARCHAR(40) NOT NULL,
  PRIMARY KEY (season_id,`rank`),
  CONSTRAINT fk_season_players_season FOREIGN KEY (season_id) REFERENCES leaderboard_seasons(id) ON DELETE CASCADE,
  INDEX idx_leaderboard_season_players_user (season_id,user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_rooms (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  access_code VARCHAR(16) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  host_user_id VARCHAR(191) NOT NULL,
  mode VARCHAR(12) NOT NULL CHECK (mode IN ('QUIZ','TRAIL','REEL','TRYHARD')),
  quiz_ids JSON NOT NULL,
  categories JSON NOT NULL,
  question_limit INT NOT NULL DEFAULT 10,
  status VARCHAR(12) NOT NULL DEFAULT 'LOBBY' CHECK (status IN ('LOBBY','PLAYING','FINISHED')),
  question_number INT NOT NULL DEFAULT 0,
  total_questions INT NOT NULL DEFAULT 0,
  current_turn_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  competition_type VARCHAR(16) NOT NULL DEFAULT 'COOP' CHECK (competition_type IN ('COOP','DUEL','TEAMS','FREE_FOR_ALL')),
  minimum_players INT NOT NULL DEFAULT 2,
  CONSTRAINT fk_group_room_host FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_group_rooms_code_status (access_code,status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_players (
  room_id VARCHAR(191) NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  player_name VARCHAR(80) NOT NULL,
  avatar_data_url MEDIUMTEXT,
  order_index INT NOT NULL,
  score INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  incorrect_count INT NOT NULL DEFAULT 0,
  guardian_used TINYINT NOT NULL DEFAULT 0,
  guardian_active TINYINT NOT NULL DEFAULT 0,
  seat_switch_used TINYINT NOT NULL DEFAULT 0,
  joined_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  team_no TINYINT NOT NULL DEFAULT 1 CHECK (team_no IN (1,2)),
  last_active_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  response_time_ms BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id,user_id),
  UNIQUE KEY uq_group_room_order (room_id,order_index),
  CONSTRAINT fk_group_players_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_players_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_group_room_players_order (room_id,order_index),
  INDEX idx_group_room_players_team_order (room_id,team_no,order_index)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_events (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  room_id VARCHAR(191) NOT NULL,
  player_name VARCHAR(80) NOT NULL,
  message VARCHAR(240) NOT NULL,
  event_type VARCHAR(20) NOT NULL DEFAULT 'NOTICE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_group_events_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  INDEX idx_group_room_events_created (room_id,created_at,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_player_skills (
  room_id VARCHAR(191) NOT NULL,
  user_id VARCHAR(191) NOT NULL,
  skill_code VARCHAR(40) NOT NULL,
  question_number INT NOT NULL DEFAULT 0,
  consumed TINYINT NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id,user_id,skill_code),
  CONSTRAINT fk_group_player_skills_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_player_skills_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_messages (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  room_id VARCHAR(191) NOT NULL,
  author_id VARCHAR(191) NOT NULL,
  author_name VARCHAR(80) NOT NULL,
  content VARCHAR(500) NOT NULL,
  team_no TINYINT NULL DEFAULT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_group_messages_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_messages_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_group_room_messages_created (room_id,created_at,id),
  INDEX idx_group_room_messages_channel (room_id,team_no,created_at,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_questions (
  room_id VARCHAR(191) NOT NULL,
  sequence_no INT NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  answered_by VARCHAR(191),
  answer_status VARCHAR(12) CHECK (answer_status IN ('CORRECT','INCORRECT','PROTECTED')),
  selected_option_id VARCHAR(191),
  answered_at DATETIME(3),
  turn_started_at DATETIME(3),
  PRIMARY KEY (room_id,sequence_no),
  UNIQUE KEY uq_group_room_question (room_id,question_id),
  CONSTRAINT fk_group_questions_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_questions_answered_by FOREIGN KEY (answered_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_group_room_questions_sequence (room_id,sequence_no)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_switch_requests (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  room_id VARCHAR(191) NOT NULL,
  requester_user_id VARCHAR(191) NOT NULL,
  target_user_id VARCHAR(191) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','DECLINED')),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_group_switch_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_switch_requester FOREIGN KEY (requester_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_switch_target FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_group_switch_requests_room (room_id,status,created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_kick_votes (
  room_id VARCHAR(191) NOT NULL,
  voter_user_id VARCHAR(191) NOT NULL,
  target_user_id VARCHAR(191) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (room_id,voter_user_id,target_user_id),
  CONSTRAINT fk_group_kick_vote_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_kick_vote_voter FOREIGN KEY (voter_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_kick_vote_target FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_group_kick_votes_target (room_id,target_user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS group_room_match_results (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  match_id VARCHAR(191) NOT NULL,
  room_id VARCHAR(191) NOT NULL,
  match_number INT NOT NULL,
  user_id VARCHAR(191),
  player_name VARCHAR(80) NOT NULL,
  team_no TINYINT NOT NULL DEFAULT 1,
  score INT NOT NULL DEFAULT 0,
  correct_count INT NOT NULL DEFAULT 0,
  incorrect_count INT NOT NULL DEFAULT 0,
  response_time_ms BIGINT NOT NULL DEFAULT 0,
  finished_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_group_match_result_room FOREIGN KEY (room_id) REFERENCES group_rooms(id) ON DELETE CASCADE,
  CONSTRAINT fk_group_match_result_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE KEY uq_group_match_result_player (match_id,user_id),
  UNIQUE KEY uq_group_room_match_number_player (room_id,match_number,user_id),
  INDEX idx_group_match_results_room (room_id,match_number,finished_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS forum_posts (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  author_id VARCHAR(191) NOT NULL,
  content VARCHAR(2000) NOT NULL CHECK (CHAR_LENGTH(content) BETWEEN 2 AND 2000),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_forum_posts_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_forum_posts_created (created_at,id),
  INDEX idx_forum_posts_author_created (author_id,created_at,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS forum_comments (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  post_id VARCHAR(191) NOT NULL,
  parent_comment_id VARCHAR(191),
  author_id VARCHAR(191) NOT NULL,
  content VARCHAR(1000) NOT NULL CHECK (CHAR_LENGTH(content) BETWEEN 2 AND 1000),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_forum_comments_post FOREIGN KEY (post_id) REFERENCES forum_posts(id) ON DELETE CASCADE,
  CONSTRAINT fk_forum_comments_parent FOREIGN KEY (parent_comment_id) REFERENCES forum_comments(id) ON DELETE CASCADE,
  CONSTRAINT fk_forum_comments_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_forum_comments_post_created (post_id,created_at,id),
  INDEX idx_forum_comments_parent (parent_comment_id)
) ENGINE=InnoDB;
