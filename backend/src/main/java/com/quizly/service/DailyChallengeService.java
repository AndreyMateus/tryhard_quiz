package com.quizly.service;

import com.quizly.repository.QuizRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@Service
public class DailyChallengeService {
    public record Challenge(String date, QuizRepository.QuizCard quiz, boolean completedToday, int currentStreak, int bestStreak, int bonusXp) {}
    private final JdbcTemplate jdbc;
    private final QuizRepository quizzes;
    private final ExperienceService experience;
    private final ZoneId zone;
    private static final int BONUS_XP = 20;

    public DailyChallengeService(JdbcTemplate jdbc, QuizRepository quizzes, ExperienceService experience,
                                 @Value("${quiz.reporting.time-zone:America/Sao_Paulo}") String timeZone) {
        this.jdbc = jdbc; this.quizzes = quizzes; this.experience = experience; this.zone = ZoneId.of(timeZone);
    }

    public Challenge current(String userId) {
        LocalDate today = LocalDate.now(zone);
        QuizRepository.QuizCard quiz = quizFor(today);
        boolean completed = jdbc.queryForObject("SELECT COUNT(*) FROM daily_challenge_completions WHERE user_id=? AND challenge_date=?", Integer.class, userId, today.toString()) > 0;
        return new Challenge(today.toString(), quiz, completed, streak(userId, today), bestStreak(userId), BONUS_XP);
    }

    @Transactional
    public int completeIfDaily(String userId, String quizId, String attemptId) {
        LocalDate today = LocalDate.now(zone);
        QuizRepository.QuizCard assigned = quizFor(today);
        if (assigned == null || !assigned.id().equals(quizId)) return 0;
        int inserted = jdbc.update("INSERT OR IGNORE INTO daily_challenge_completions(user_id,challenge_date,quiz_id,attempt_id,bonus_xp) VALUES(?,?,?,?,?)", userId, today.toString(), quizId, attemptId, BONUS_XP);
        if (inserted == 0) return 0;
        experience.awardForDailyChallenge(userId, today.toString(), attemptId, BONUS_XP);
        return BONUS_XP;
    }

    private QuizRepository.QuizCard quizFor(LocalDate date) {
        List<QuizRepository.QuizCard> available = quizzes.listAll();
        if (available.isEmpty()) return null;
        String assignedId = jdbc.query("SELECT quiz_id FROM daily_challenge_assignments WHERE challenge_date=?", rs -> rs.next() ? rs.getString(1) : null, date.toString());
        String queriedId = assignedId;
        boolean assignmentIsAvailable = queriedId != null && available.stream().anyMatch(item -> item.id().equals(queriedId));
        if (!assignmentIsAvailable) {
            assignedId = available.get(Math.floorMod(date.toEpochDay(), available.size())).id();
            jdbc.update("INSERT INTO daily_challenge_assignments(challenge_date,quiz_id) VALUES(?,?) ON CONFLICT(challenge_date) DO UPDATE SET quiz_id=excluded.quiz_id", date.toString(), assignedId);
            String fallbackId = assignedId;
            String saved = jdbc.query("SELECT quiz_id FROM daily_challenge_assignments WHERE challenge_date=?", rs -> rs.next() ? rs.getString(1) : fallbackId, date.toString());
            assignedId = saved;
        }
        String finalId = assignedId;
        return available.stream().filter(item -> item.id().equals(finalId)).findFirst().orElse(null);
    }

    private int streak(String userId, LocalDate today) {
        List<String> dates = jdbc.query("SELECT challenge_date FROM daily_challenge_completions WHERE user_id=? ORDER BY challenge_date DESC", (rs, n) -> rs.getString(1), userId);
        LocalDate expected = dates.contains(today.toString()) ? today : today.minusDays(1);
        int count = 0;
        for (String date : dates) {
            LocalDate completed = LocalDate.parse(date);
            if (completed.equals(expected)) { count++; expected = expected.minusDays(1); }
            else if (completed.isBefore(expected)) break;
        }
        return count;
    }

    private int bestStreak(String userId) {
        List<String> dates = jdbc.query("SELECT challenge_date FROM daily_challenge_completions WHERE user_id=? ORDER BY challenge_date", (rs, n) -> rs.getString(1), userId);
        int best = 0, current = 0; LocalDate previous = null;
        for (String value : dates) {
            LocalDate date = LocalDate.parse(value);
            current = previous != null && date.equals(previous.plusDays(1)) ? current + 1 : 1;
            best = Math.max(best, current); previous = date;
        }
        return best;
    }
}
