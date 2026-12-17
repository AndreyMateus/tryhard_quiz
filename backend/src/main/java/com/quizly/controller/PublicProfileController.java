package com.quizly.controller;

import com.quizly.repository.QuizRepository;
import com.quizly.service.ExperienceService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.ArrayList;

@RestController
@RequestMapping("/api/public/users")
public class PublicProfileController {
    public record PublicPlayer(String id, String name, String avatarDataUrl, String publicCoverDataUrl, String bio, String instagramUrl, String youtubeUrl, String twitchUrl, String createdAt, int bestCombo, int quizCount, ExperienceService.ProfileProgress progress, PublicStats stats, List<PublicReward> earnedRewards, List<PublicAchievement> achievements, List<MasteredSubject> subjects, List<LearningEvolution> learningEvolution, List<CompetitiveSession> competitiveHistory, List<PublicGroupMatchResult> groupMatchHistory, List<QuizRepository.QuizCard> quizzes) {}
    public record PublicStats(int completedQuizzes,int questionsAnswered,int correctAnswers,int accuracyPercent,int reelSessions,int reelCorrect,int reelExperience) {}
    public record PublicReward(String id, String name, String type, int level, String cssClass, boolean equipped) {}
    public record PublicAchievement(String id,String title,String description,int currentValue,int goalValue,boolean unlocked) {}
    public record MasteredSubject(String subject,long answered,long correct,int masteryPercent,boolean mastered) {}
    public record LearningEvolution(String date,int answers,int correctAnswers,int accuracyPercent,int cumulativeAccuracyPercent) {}
    private record DailyLearning(String date,long answers,long correct) {}
    public record CompetitiveSession(String id,String mode,String status,String startedAt,String finishedAt,int totalQuestions,int correctCount,int incorrectCount,int bestCombo,int totalExperience) {}
    public record PublicGroupMatchResult(String id,int matchNumber,String roomName,String competitionType,String finishedAt,int score,int correctAnswers,int incorrectAnswers,long responseTimeMs) {}
    private record PlayerRow(String id, String name, String avatarDataUrl, String publicCoverDataUrl, String bio, String instagramUrl, String youtubeUrl, String twitchUrl, String createdAt) {}
    public record PlayerSearchResult(String id,String name,String avatarDataUrl) {}

    private final JdbcTemplate jdbc;
    private final QuizRepository quizzes;
    private final ExperienceService experience;

    public PublicProfileController(JdbcTemplate jdbc, QuizRepository quizzes, ExperienceService experience) {
        this.jdbc=jdbc; this.quizzes=quizzes; this.experience=experience;
    }

    @GetMapping("/search")
    public List<PlayerSearchResult> searchProfiles(@RequestParam(defaultValue="") String q) {
        String term=q==null?"":q.trim();
        if(term.length()<2) return List.of();
        String pattern="%"+term+"%";
        return jdbc.query("SELECT id,name,avatar_data_url FROM users WHERE name LIKE ? ORDER BY name LIMIT 20",
            (rs,n)->new PlayerSearchResult(rs.getString("id"),rs.getString("name"),rs.getString("avatar_data_url")),pattern);
    }

    @GetMapping("/{userId}")
    public PublicPlayer getProfile(@PathVariable String userId) {
        List<PlayerRow> rows=jdbc.query("SELECT id,name,avatar_data_url,public_cover_data_url,public_bio,instagram_url,youtube_url,twitch_url,created_at FROM users WHERE id=?",
            (rs,n)->new PlayerRow(rs.getString("id"),rs.getString("name"),rs.getString("avatar_data_url"),rs.getString("public_cover_data_url"),rs.getString("public_bio"),rs.getString("instagram_url"),rs.getString("youtube_url"),rs.getString("twitch_url"),rs.getString("created_at")),userId);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Perfil não encontrado");
        PlayerRow player=rows.get(0);
        ExperienceService.ProfileProgress progress=experience.profile(userId);
        List<PublicReward> earned=progress.rewards().stream().filter(reward->progress.unlockedRewardIds().contains(reward.id())).map(reward->new PublicReward(reward.id(),reward.name(),reward.type(),reward.level(),reward.cssClass(),reward.id().equals(reward.type().equals("border")?progress.equippedBorder():progress.equippedFont()))).toList();
        Integer bestCombo=jdbc.queryForObject("SELECT COALESCE(MAX(best_combo),0) FROM reel_sessions WHERE user_id=?",Integer.class,userId);
        PublicStats stats=publicStats(userId);
        List<PublicAchievement> achievements=achievements(stats,bestCombo==null?0:bestCombo);
        List<MasteredSubject> subjects=masteredSubjects(userId);
        List<LearningEvolution> learningEvolution=learningEvolution(userId);
        List<CompetitiveSession> competitiveHistory=jdbc.query("SELECT id,mode,status,started_at,finished_at,total_questions,correct_count,incorrect_count,best_combo,total_experience FROM reel_sessions WHERE user_id=? AND status='FINISHED' ORDER BY started_at DESC,id DESC LIMIT 10",
            (rs,n)->new CompetitiveSession(rs.getString("id"),rs.getString("mode"),rs.getString("status"),rs.getString("started_at"),rs.getString("finished_at"),rs.getInt("total_questions"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("best_combo"),rs.getInt("total_experience")),userId);
        List<PublicGroupMatchResult> groupMatchHistory=jdbc.query("SELECT r.match_id,r.match_number,COALESCE(g.name,'Sala de grupo') room_name,COALESCE(g.competition_type,'COOP') competition_type,r.finished_at,r.score,r.correct_count,r.incorrect_count,r.response_time_ms FROM group_room_match_results r LEFT JOIN group_rooms g ON g.id=r.room_id WHERE r.user_id=? ORDER BY r.finished_at DESC,r.match_number DESC LIMIT 30",
            (rs,n)->new PublicGroupMatchResult(rs.getString("match_id"),rs.getInt("match_number"),rs.getString("room_name"),rs.getString("competition_type"),rs.getString("finished_at"),rs.getInt("score"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getLong("response_time_ms")),userId);
        List<QuizRepository.QuizCard> playerQuizzes=quizzes.listMine(userId);
        return new PublicPlayer(player.id(),player.name(),player.avatarDataUrl(),player.publicCoverDataUrl(),player.bio(),player.instagramUrl(),player.youtubeUrl(),player.twitchUrl(),player.createdAt(),bestCombo==null?0:bestCombo,playerQuizzes.size(),progress,stats,earned,achievements,subjects,learningEvolution,competitiveHistory,groupMatchHistory,playerQuizzes);
    }

    private PublicStats publicStats(String userId) {
        List<int[]> rows=jdbc.query("SELECT (SELECT COUNT(DISTINCT a.id) FROM quiz_attempts a WHERE a.user_id=? AND a.finished_at IS NOT NULL) completed_quizzes,(SELECT COUNT(*) FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id WHERE a.user_id=?) quiz_answers,(SELECT COALESCE(SUM(aa.is_correct),0) FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id WHERE a.user_id=?) quiz_correct,(SELECT COALESCE(SUM(total_questions),0) FROM reel_sessions WHERE user_id=? AND status='FINISHED') reel_answers,(SELECT COALESCE(SUM(correct_count),0) FROM reel_sessions WHERE user_id=? AND status='FINISHED') reel_correct,(SELECT COUNT(*) FROM reel_sessions WHERE user_id=? AND status='FINISHED') reel_sessions,(SELECT COALESCE(SUM(total_experience),0) FROM reel_sessions WHERE user_id=? AND status='FINISHED') reel_experience",
            (rs,n)->{int quizAnswers=rs.getInt("quiz_answers"),reelAnswers=rs.getInt("reel_answers"),quizCorrect=rs.getInt("quiz_correct"),reelCorrect=rs.getInt("reel_correct"),answered=quizAnswers+reelAnswers,correct=quizCorrect+reelCorrect;return new int[]{rs.getInt("completed_quizzes"),answered,correct,answered==0?0:(int)Math.round(correct*100.0/answered),rs.getInt("reel_sessions"),reelCorrect,rs.getInt("reel_experience")};},userId,userId,userId,userId,userId,userId,userId);
        int[] value=rows.get(0);
        return new PublicStats(value[0],value[1],value[2],value[3],value[4],value[5],value[6]);
    }

    private List<PublicAchievement> achievements(PublicStats stats,int bestCombo) {
        int answers=stats.questionsAnswered(),precisionProgress=Math.min(20,stats.correctAnswers());
        return List.of(
            new PublicAchievement("first-quiz","Primeiro passo","Conclua seu primeiro quiz.",Math.min(1,stats.completedQuizzes()),1,stats.completedQuizzes()>=1),
            new PublicAchievement("quiz-explorer","Explorador de quizzes","Conclua 10 quizzes.",Math.min(10,stats.completedQuizzes()),10,stats.completedQuizzes()>=10),
            new PublicAchievement("century","Centena de respostas","Responda 100 questões em quizzes ou no Reel.",Math.min(100,answers),100,answers>=100),
            new PublicAchievement("precision","Mira certeira","Alcance pelo menos 80% de acerto após 20 respostas.",precisionProgress,20,answers>=20&&stats.accuracyPercent()>=80),
            new PublicAchievement("combo-10","Combo em alta","Alcance um combo de 10 no Reel.",Math.min(10,bestCombo),10,bestCombo>=10),
            new PublicAchievement("combo-25","Combo lendário","Alcance um combo de 25 no Reel.",Math.min(25,bestCombo),25,bestCombo>=25)
        );
    }

    private List<MasteredSubject> masteredSubjects(String userId) {
        String answers="""
            SELECT q.category subject,aa.is_correct correct FROM attempt_answers aa JOIN quiz_attempts a ON a.id=aa.attempt_id JOIN quizzes q ON q.id=a.quiz_id WHERE a.user_id=?
            UNION ALL
            SELECT q.category subject,ra.is_correct correct FROM reel_answers ra JOIN reel_sessions s ON s.id=ra.session_id JOIN quizzes q ON q.id=ra.quiz_id WHERE s.user_id=?
            """;
        return jdbc.query("SELECT subject,COUNT(*) answered,SUM(correct) correct FROM ("+answers+") performance GROUP BY subject ORDER BY SUM(correct)*1.0/COUNT(*) DESC,COUNT(*) DESC,subject ASC",
            (rs,n)->{long answered=rs.getLong("answered"),correct=rs.getLong("correct");int percent=(int)Math.round(correct*100.0/answered);return new MasteredSubject(rs.getString("subject"),answered,correct,percent,answered>=5&&percent>=80);},userId,userId);
    }

    private List<LearningEvolution> learningEvolution(String userId) {
        String activity="""
            SELECT DATE(finished_at) day,total_questions answers,correct_count correct FROM quiz_attempts
            WHERE user_id=? AND finished_at IS NOT NULL AND total_questions>0
            UNION ALL
            SELECT DATE(finished_at) day,total_questions answers,correct_count correct FROM reel_sessions
            WHERE user_id=? AND status='FINISHED' AND finished_at IS NOT NULL AND total_questions>0
            """;
        List<DailyLearning> days=jdbc.query("SELECT day,SUM(answers) answers,SUM(correct) correct FROM ("+activity+") events WHERE day IS NOT NULL GROUP BY day ORDER BY day ASC",
            (rs,n)->new DailyLearning(rs.getString("day"),rs.getLong("answers"),rs.getLong("correct")),userId,userId);
        long totalAnswers=0,totalCorrect=0;
        List<LearningEvolution> evolution=new ArrayList<>();
        for(DailyLearning day:days) {
            totalAnswers+=day.answers(); totalCorrect+=day.correct();
            int dailyAccuracy=day.answers()==0?0:(int)Math.round(day.correct()*100.0/day.answers());
            int cumulativeAccuracy=totalAnswers==0?0:(int)Math.round(totalCorrect*100.0/totalAnswers);
            evolution.add(new LearningEvolution(day.date(),(int)day.answers(),(int)day.correct(),dailyAccuracy,cumulativeAccuracy));
        }
        return evolution.stream().skip(Math.max(0,evolution.size()-30)).toList();
    }
}
