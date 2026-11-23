package com.quizly.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class ExperienceService {
    public record Reward(String id, int level, String type, String name, String description, String cssClass) {}
    public record ProfileProgress(int experience, int level, int levelStartExperience, int nextLevelExperience, int progressPercent, boolean isMax, String equippedBorder, String equippedFont, List<Reward> rewards, List<String> unlockedRewardIds) {}

    private static final int MAX_LEVEL = 75;
    private static final List<Reward> REWARDS = List.of(
        new Reward("border-level-1", 1, "border", "Borda de estudante", "Uma moldura para marcar o início da sua jornada.", "profile-border-level-1"),
        new Reward("font-leaf", 5, "font", "Fonte folha", "Cor verde para o nome do perfil.", "profile-font-leaf"),
        new Reward("border-bronze", 10, "border", "Borda bronze", "Moldura bronze para o cartão de perfil.", "profile-border-bronze"),
        new Reward("font-ocean", 15, "font", "Fonte oceano", "Cor azul para o nome do perfil.", "profile-font-ocean"),
        new Reward("border-silver", 20, "border", "Borda prata", "Moldura prata para o cartão de perfil.", "profile-border-silver"),
        new Reward("font-violet", 25, "font", "Fonte violeta", "Cor violeta para o nome do perfil.", "profile-font-violet"),
        new Reward("border-gold", 30, "border", "Borda dourada", "Moldura dourada para sua jornada.", "profile-border-gold"),
        new Reward("font-crimson", 35, "font", "Fonte carmesim", "Nome em vermelho intenso.", "profile-font-crimson"),
        new Reward("border-ruby", 40, "border", "Borda rubi", "Moldura vermelha para quem segue avançando.", "profile-border-ruby"),
        new Reward("font-gold", 45, "font", "Fonte dourada", "Nome em dourado de destaque.", "profile-font-gold"),
        new Reward("border-obsidian", 50, "border", "Borda obsidiana", "Moldura escura com brilho violeta.", "profile-border-obsidian"),
        new Reward("font-ice", 55, "font", "Fonte gelo", "Nome em azul claro.", "profile-font-ice"),
        new Reward("border-diamond", 60, "border", "Borda diamante", "Moldura azul cristalina.", "profile-border-diamond"),
        new Reward("font-emerald", 65, "font", "Fonte esmeralda", "Nome em verde esmeralda.", "profile-font-emerald"),
        new Reward("border-neon", 70, "border", "Borda neon multicolorida", "Moldura colorida com brilho neon.", "profile-border-neon"),
        new Reward("border-crown", 75, "border", "Borda lendária MAX", "A recompensa máxima da jornada, alcançada no nível 75.", "profile-border-crown")
    );

    private final JdbcTemplate jdbc;

    public ExperienceService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public int awardForAttempt(String userId, int correctAnswers, String attemptId) {
        if (userId == null || userId.isBlank()) return 0;
        if (jdbc.queryForObject("SELECT COUNT(*) FROM experience_events WHERE event_type='QUIZ_ATTEMPT' AND source_id=?", Integer.class, attemptId) > 0) return 0;
        int points = 10 + Math.max(0, correctAnswers) * 2;
        jdbc.update("UPDATE users SET experience=experience+? WHERE id=?", points, userId);
        jdbc.update("INSERT INTO experience_events(id,user_id,event_type,source_id,amount,created_at) VALUES(?,?,'QUIZ_ATTEMPT',?,?,?)", UUID.randomUUID().toString(), userId, attemptId, points, java.sql.Timestamp.from(java.time.Instant.now()));
        return points;
    }

    @Transactional
    public void awardForDailyChallenge(String userId, String challengeDate, String attemptId, int points) {
        String sourceId = userId + ":" + challengeDate;
        int inserted = jdbc.update("INSERT IGNORE INTO experience_events(id,user_id,event_type,source_id,amount,created_at) VALUES(?,?,'DAILY_CHALLENGE',?,?,?)",
            UUID.randomUUID().toString(), userId, sourceId, points, java.sql.Timestamp.from(java.time.Instant.now()));
        if (inserted > 0) jdbc.update("UPDATE users SET experience=experience+? WHERE id=?", points, userId);
    }

    @Transactional
    public void awardForReelAnswer(String userId, String sessionId, String answerId, int points) {
        jdbc.update("UPDATE users SET experience=experience+? WHERE id=?", points, userId);
        jdbc.update("INSERT INTO experience_events(id,user_id,event_type,source_id,reel_session_id,amount,created_at) VALUES(?,?,'REEL_ANSWER',?,?,?,?)", UUID.randomUUID().toString(), userId, answerId, sessionId, points, java.sql.Timestamp.from(java.time.Instant.now()));
    }

    public ProfileProgress profile(String userId) {
        var rows = jdbc.query(
            "SELECT experience,equipped_border,equipped_font,role FROM users WHERE id=?",
            (rs, row) -> new Object[]{rs.getInt("experience"), rs.getString("equipped_border"), rs.getString("equipped_font"), rs.getString("role")},
            userId
        );
        if (rows.isEmpty()) throw new IllegalArgumentException("Perfil não encontrado");
        Object[] row = rows.get(0);
        int experience = (int) row[0];
        int level = Math.min(MAX_LEVEL, experience / 100 + 1);
        int levelStart = (level - 1) * 100;
        int nextLevel = level == MAX_LEVEL ? MAX_LEVEL * 100 : level * 100;
        int progress = level == MAX_LEVEL ? 100 : Math.min(100, Math.max(0, (experience - levelStart)));
        boolean admin = "ADMIN".equals(row[3]);
        List<String> unlocked = REWARDS.stream().filter(reward -> admin || reward.level() <= level).map(Reward::id).toList();
        return new ProfileProgress(experience, level, levelStart, nextLevel, progress, level == MAX_LEVEL, (String) row[1], (String) row[2], REWARDS, unlocked);
    }

    @Transactional
    public void equip(String userId, String type, String rewardId) {
        if ("font".equals(type) && "font-default".equals(rewardId)) {
            jdbc.update("UPDATE users SET equipped_font='font-default' WHERE id=?", userId);
            return;
        }
        Reward reward = REWARDS.stream().filter(item -> item.id().equals(rewardId) && item.type().equals(type)).findFirst()
            .orElseThrow(() -> new IllegalArgumentException("Recompensa inválida"));
        ProfileProgress current = profile(userId);
        if (!current.unlockedRewardIds().contains(reward.id())) throw new IllegalArgumentException("Essa recompensa ainda está bloqueada");
        String column = switch (type) {
            case "border" -> "equipped_border";
            case "font" -> "equipped_font";
            default -> throw new IllegalArgumentException("Tipo de recompensa inválido");
        };
        jdbc.update("UPDATE users SET " + column + "=? WHERE id=?", reward.id(), userId);
    }
}



