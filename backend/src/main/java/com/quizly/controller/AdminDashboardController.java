package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.LeaderboardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.security.core.Authentication;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Locale;

import java.util.List;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.function.IntFunction;

@RestController
@RequestMapping("/api/admin")
@Tag(name = "Administração", description = "Painel global, auditoria e detalhes das tentativas e sessões Reel.")
@SecurityRequirement(name = "BearerAuth")
public class AdminDashboardController {
    public record UserRecord(String id,String name,String email,String role,int experience,int level,String equippedBorder,String equippedFont,int quizzes,int favorites,int attempts,String createdAt) {}
    public record AttemptRecord(String id,String quizId,String quizTitle,String userId,String userName,String userEmail,int score,int correctCount,int totalQuestions,int timeSpentSeconds,String startedAt,String finishedAt) {}
    public record QuizRecord(String id,String title,String category,String difficulty,String authorId,String authorName,boolean published,String approvalStatus,int questionCount,String createdAt) {}
    public record FavoriteRecord(String userId,String userName,String userEmail,String quizId,String quizTitle,String createdAt) {}
    public record ReelSessionRecord(String id,String userId,String userName,String userEmail,String status,String categories,int totalQuestions,int correctCount,int incorrectCount,int bestCombo,int totalExperience,String startedAt,String finishedAt) {}
    public record ReelAnswerRecord(String id,String quizId,String questionId,String question,String selectedAnswer,String correctAnswer,boolean correct,int comboAfter,int experienceGained,int timeTakenSeconds,String explanation,String answeredAt) {}
    public record ReelDetail(ReelSessionRecord session,List<ReelAnswerRecord> answers) {}
    public record AdminAuditRecord(String id,String actorId,String actorName,String actorEmail,String actorRole,String action,String resourceType,String resourceId,String details,String createdAt) {}
    public record DailyActivity(String date,long registrations,long answers,long correctAnswers,long incorrectAnswers) {}
    public record CategoryPerformance(String category,long correctAnswers,long incorrectAnswers) {}
    public record PageResult<T>(List<T> items,int page,int size,long totalElements,int totalPages) {}
    public record Dashboard(int users,int admins,int quizzes,int publishedQuizzes,int attempts,int completedAttempts,int auditEvents,long totalExperience,int favorites,long reports,long openReports,long registeredToday,long answersToday,long usersAnsweredToday,long correctAnswersToday,long incorrectAnswersToday,String reportingTimeZone,List<DailyActivity> activityByDay,List<CategoryPerformance> categoryPerformance,List<UserRecord> userRecords,List<AttemptRecord> attemptRecords,List<QuizRecord> quizRecords,List<FavoriteRecord> favoriteRecords,List<AdminAuditRecord> auditEventsAll,int reelSessions,int reelAnswered,int reelCorrect,int reelIncorrect,long reelExperience,List<ReelSessionRecord> reelSessionRecords) {}
    public record AnswerRecord(String id,String questionId,String selectedOptionId,String question,String selectedAnswer,String correctAnswer,boolean correct,int timeTakenSeconds,String explanation) {}
    public record AttemptDetail(AttemptRecord attempt,List<AnswerRecord> answers) {}
    public record PlayerProfile(String id,String name,String email,int level,int experience,String avatarDataUrl,String publicCoverDataUrl,String publicBio,String instagramUrl,String youtubeUrl,String twitchUrl,String equippedBorder,String equippedFont) {}
    public record PlayerProfileUpdate(@NotBlank @Size(min=2,max=80) String name,@Email @NotBlank @Size(max=254) String email,@jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(75) int level,@Size(max=700_000) String avatarDataUrl,@Size(max=700_000) String publicCoverDataUrl,@Size(max=220) String publicBio,@Size(max=250) String instagramUrl,@Size(max=250) String youtubeUrl,@Size(max=250) String twitchUrl,@NotBlank @Size(max=40) String equippedBorder,@NotBlank @Size(max=40) String equippedFont) {}
    public record RankingResetRequest(@NotBlank String ranking) {}

    private final JdbcTemplate jdbc;
    private final AuditRepository audit;
    private final LeaderboardService leaderboard;
    private final ZoneId reportingZone;
    private static final DateTimeFormatter SQL_TIMESTAMP=DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final int DEFAULT_PAGE_SIZE=25;

    @org.springframework.beans.factory.annotation.Autowired
    public AdminDashboardController(JdbcTemplate jdbc,AuditRepository audit,@Value("${quiz.reporting.time-zone:America/Sao_Paulo}") String reportingTimeZone,LeaderboardService leaderboard) {
        this.jdbc=jdbc;
        this.audit=audit;
        this.leaderboard=leaderboard;
        this.reportingZone=ZoneId.of(reportingTimeZone);
    }

    public AdminDashboardController(JdbcTemplate jdbc,AuditRepository audit,String reportingTimeZone) { this(jdbc,audit,reportingTimeZone,new LeaderboardService(jdbc)); }

    @GetMapping("/dashboard")
    @Operation(summary = "Carregar dados globais do painel administrativo")
    public Dashboard dashboard() {
        int users=count("SELECT COUNT(*) FROM users");
        int admins=count("SELECT COUNT(*) FROM users WHERE role='ADMIN'");
        int quizzes=count("SELECT COUNT(*) FROM quizzes");
        int published=count("SELECT COUNT(*) FROM quizzes WHERE published=1");
        int attempts=count("SELECT COUNT(*) FROM quiz_attempts");
        int completed=count("SELECT COUNT(*) FROM quiz_attempts WHERE finished_at IS NOT NULL");
        Long experience=jdbc.queryForObject("SELECT COALESCE(SUM(experience),0) FROM users",Long.class);
        int favorites=count("SELECT COUNT(*) FROM user_favorites");
        long reports=countLong("SELECT COUNT(*) FROM content_reports");
        long openReports=countLong("SELECT COUNT(*) FROM content_reports WHERE status='OPEN'");
        DateRange today=dateRange(LocalDate.now(reportingZone));
        long registeredToday=countLong("SELECT COUNT(*) FROM users WHERE created_at>=? AND created_at<?",today.start(),today.end());
        String answerActions="'QUIZ_ANSWER_CORRECT','QUIZ_ANSWER_INCORRECT','REEL_ANSWER_CORRECT','REEL_ANSWER_INCORRECT'";
        long answersToday=countLong("SELECT COUNT(*) FROM audit_logs WHERE action IN ("+answerActions+") AND created_at>=? AND created_at<?",today.start(),today.end());
        long usersAnsweredToday=countLong("SELECT COUNT(DISTINCT actor_id) FROM audit_logs WHERE actor_id IS NOT NULL AND action IN ("+answerActions+") AND created_at>=? AND created_at<?",today.start(),today.end());
        long correctAnswersToday=countLong("SELECT COUNT(*) FROM audit_logs WHERE action IN ('QUIZ_ANSWER_CORRECT','REEL_ANSWER_CORRECT') AND created_at>=? AND created_at<?",today.start(),today.end());
        long incorrectAnswersToday=countLong("SELECT COUNT(*) FROM audit_logs WHERE action IN ('QUIZ_ANSWER_INCORRECT','REEL_ANSWER_INCORRECT') AND created_at>=? AND created_at<?",today.start(),today.end());
        List<DailyActivity> activityByDay=activityByDay();
        List<CategoryPerformance> categoryPerformance=categoryPerformance();
        int reelSessions=count("SELECT COUNT(*) FROM reel_sessions");
        int reelAnswered=count("SELECT COALESCE(SUM(total_questions),0) FROM reel_sessions");
        int reelCorrect=count("SELECT COALESCE(SUM(correct_count),0) FROM reel_sessions");
        int reelIncorrect=count("SELECT COALESCE(SUM(incorrect_count),0) FROM reel_sessions");
        Long reelExperience=jdbc.queryForObject("SELECT COALESCE(SUM(total_experience),0) FROM reel_sessions",Long.class);
        return new Dashboard(users,admins,quizzes,published,attempts,completed,audit.count(),experience==null?0:experience,favorites,reports,openReports,
            registeredToday,answersToday,usersAnsweredToday,correctAnswersToday,incorrectAnswersToday,reportingZone.getId(),activityByDay,categoryPerformance,
            userPage(0),attemptPage(0),quizPage(0),favoritePage(0),auditPage(0),
            reelSessions,reelAnswered,reelCorrect,reelIncorrect,reelExperience==null?0:reelExperience,reelPage(0));
    }

    @GetMapping("/records/{section}")
    @Operation(summary = "Consultar uma página de registros administrativos", description = "As seções disponíveis são users, favorites, quizzes, attempts, reels e audit. O tamanho é limitado pelo servidor.")
    public PageResult<?> records(@PathVariable String section,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size,@RequestParam(defaultValue="ALL") String filter) {
        int pageSize=Math.max(1,Math.min(size,100));
        return switch(section) {
            case "users" -> paged(p->userPage(p,pageSize),page,pageSize,count("SELECT COUNT(*) FROM users"));
            case "favorites" -> paged(p->favoritePage(p,pageSize),page,pageSize,count("SELECT COUNT(*) FROM user_favorites"));
            case "quizzes" -> paged(p->quizPage(p,pageSize),page,pageSize,count("SELECT COUNT(*) FROM quizzes"));
            case "attempts" -> paged(p->attemptPage(p,pageSize),page,pageSize,count("SELECT COUNT(*) FROM quiz_attempts"));
            case "reels" -> paged(p->reelPage(p,pageSize),page,pageSize,count("SELECT COUNT(*) FROM reel_sessions"));
            case "audit" -> {
                String auditFilter=normalizeAuditFilter(filter);
                yield paged(p->auditPage(p,pageSize,auditFilter),page,pageSize,auditCount(auditFilter));
            }
            default -> throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Seção administrativa não encontrada");
        };
    }

    private <T> PageResult<T> paged(IntFunction<List<T>> loadPage,int requestedPage,int size,long total) {
        int totalPages=(int)Math.ceil((double)total/size);
        int page=totalPages==0?0:Math.max(0,Math.min(requestedPage,totalPages-1));
        return new PageResult<>(loadPage.apply(page),page,size,total,totalPages);
    }

    private int offset(int page,int size) { return Math.max(0,Math.min(page,1_000_000))*size; }

    @GetMapping("/players/search")
    @Operation(summary = "Pesquisar jogadores pelo nome ou e-mail no painel administrativo")
    public List<UserRecord> searchPlayers(@RequestParam(defaultValue="") String q) {
        String term=q==null?"":q.trim();
        if(term.isBlank()) return List.of();
        if(term.length()>100) term=term.substring(0,100);
        String pattern="%"+term.replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        return jdbc.query("SELECT u.id,u.name,u.email,u.role,u.experience,u.equipped_border,u.equipped_font,u.created_at,(SELECT COUNT(*) FROM quizzes q WHERE q.author_id=u.id) quiz_count,(SELECT COUNT(*) FROM user_favorites f WHERE f.user_id=u.id) favorite_count,(SELECT COUNT(*) FROM quiz_attempts a WHERE a.user_id=u.id) attempt_count FROM users u WHERE LOWER(u.name) LIKE LOWER(?) ESCAPE '!' OR LOWER(u.email) LIKE LOWER(?) ESCAPE '!' ORDER BY LOWER(u.name),u.id LIMIT 50",
            (rs,row)->{int xp=rs.getInt("experience");return new UserRecord(rs.getString("id"),rs.getString("name"),rs.getString("email"),rs.getString("role"),xp,Math.min(75,xp/100+1),rs.getString("equipped_border"),rs.getString("equipped_font"),rs.getInt("quiz_count"),rs.getInt("favorite_count"),rs.getInt("attempt_count"),rs.getString("created_at"));},pattern,pattern);
    }

    @GetMapping("/users/{id}")
    @Operation(summary = "Consultar perfil completo de um jogador para edição administrativa")
    public PlayerProfile playerProfile(@PathVariable String id) {
        List<PlayerProfile> rows=jdbc.query("SELECT id,name,email,experience,avatar_data_url,public_cover_data_url,public_bio,instagram_url,youtube_url,twitch_url,equipped_border,equipped_font FROM users WHERE id=?",
            (rs,row)->{int xp=rs.getInt("experience");return new PlayerProfile(rs.getString("id"),rs.getString("name"),rs.getString("email"),Math.min(75,xp/100+1),xp,rs.getString("avatar_data_url"),rs.getString("public_cover_data_url"),rs.getString("public_bio"),rs.getString("instagram_url"),rs.getString("youtube_url"),rs.getString("twitch_url"),rs.getString("equipped_border"),rs.getString("equipped_font"));},id);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Jogador não encontrado");
        return rows.get(0);
    }

    @DeleteMapping("/users/{id}")
    @Operation(summary = "Remover uma conta de jogador")
    @Transactional
    public org.springframework.http.ResponseEntity<Void> removePlayer(@PathVariable String id,Authentication authentication) {
        List<String> roles=jdbc.query("SELECT role FROM users WHERE id=?",(rs,row)->rs.getString("role"),id);
        if(roles.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Jogador não encontrado");
        if("ADMIN".equals(roles.get(0))) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Contas administrativas não podem ser removidas por esta opção");
        String actorId=null;
        if(authentication!=null&&authentication.getPrincipal() instanceof com.quizly.service.TokenService.Claims claims) actorId=claims.id();
        audit.record(actorId,"ADMIN","ADMIN_PLAYER_REMOVED","USER",id,"Conta de jogador removida pelo painel administrativo");
        jdbc.update("DELETE FROM users WHERE id=?",id);
        return org.springframework.http.ResponseEntity.noContent().build();
    }

    @org.springframework.web.bind.annotation.PutMapping("/users/{id}")
    @Operation(summary = "Atualizar perfil de um jogador como administrador")
    public PlayerProfile updatePlayerProfile(@PathVariable String id,@Valid @RequestBody PlayerProfileUpdate update,org.springframework.security.core.Authentication authentication) {
        PlayerProfile before=playerProfile(id);
        String name=update.name().trim(),email=update.email().trim().toLowerCase(Locale.ROOT);
        if(name.length()<2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe um nome com pelo menos 2 caracteres");
        Integer duplicate=jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=? AND id<>?",Integer.class,email,id);
        if(duplicate!=null&&duplicate>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Este e-mail já está em uso");
        validateAdminImage(update.avatarDataUrl()); validateAdminImage(update.publicCoverDataUrl());
        if(!java.util.Set.of("border-level-1","border-bronze","border-silver","border-gold","border-ruby","border-obsidian","border-diamond","border-neon","border-crown").contains(update.equippedBorder())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Borda equipada inválida");
        if(!java.util.Set.of("font-default","font-leaf","font-ocean","font-violet","font-crimson","font-gold","font-ice","font-emerald").contains(update.equippedFont())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Fonte equipada inválida");
        int xp=(update.level()-1)*100;
        jdbc.update("UPDATE users SET name=?,email=?,experience=?,avatar_data_url=?,public_cover_data_url=?,public_bio=?,instagram_url=?,youtube_url=?,twitch_url=?,equipped_border=?,equipped_font=? WHERE id=?",
            name,email,xp,update.avatarDataUrl(),update.publicCoverDataUrl(),cleanAdminText(update.publicBio()),cleanAdminSocialUrl(update.instagramUrl()),cleanAdminSocialUrl(update.youtubeUrl()),cleanAdminSocialUrl(update.twitchUrl()),update.equippedBorder(),update.equippedFont(),id);
        String actorId=null,actorRole="ADMIN";
        if(authentication!=null&&authentication.getPrincipal() instanceof com.quizly.service.TokenService.Claims claims) actorId=claims.id();
        audit.record(actorId,actorRole,"ADMIN_PLAYER_PROFILE_UPDATED","USER",id,"fields=name,email,level,avatar,cover,bio,socials,cosmetics; previousLevel="+before.level()+"; level="+update.level());
        return playerProfile(id);
    }

    private void validateAdminImage(String value) {
        if(value==null) return;
        String prefix="data:image/jpeg;base64,";
        if(!value.startsWith(prefix)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Envie imagens JPEG válidas");
        byte[] bytes;
        try { bytes=java.util.Base64.getDecoder().decode(value.substring(prefix.length())); }
        catch(IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A imagem está em formato inválido"); }
        if(bytes.length<4||bytes.length>512*1024||(bytes[0]&0xff)!=0xff||(bytes[1]&0xff)!=0xd8||(bytes[2]&0xff)!=0xff) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Cada imagem JPEG deve ter no máximo 512 KiB");
    }
    private String cleanAdminText(String value) { return value==null?"":value.trim(); }
    private String cleanAdminSocialUrl(String value) {
        if(value==null||value.isBlank()) return "";
        String candidate=value.trim();
        if(!candidate.matches("(?i)^https?://.*")) candidate="https://"+candidate;
        try {
            java.net.URI uri=java.net.URI.create(candidate);
            String scheme=uri.getScheme();
            if(uri.getHost()==null||!("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))) throw new IllegalArgumentException();
            return uri.toASCIIString();
        } catch(IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe links válidos para as redes sociais."); }
    }

    @PostMapping("/rankings/reset")
    @Operation(summary = "Reiniciar o período de um ranking público")
    @org.springframework.transaction.annotation.Transactional
    public java.util.Map<String,String> resetRanking(@Valid @RequestBody RankingResetRequest request,Authentication authentication) {
        String key=switch(request.ranking()) { case "quizz100" -> "leaderboard_reset_quizz100"; case "players" -> "leaderboard_reset_players"; default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Ranking inválido"); };
        LeaderboardService.ResetResult season=null;
        if("players".equals(request.ranking())) season=leaderboard.archiveCurrentAndStartNext();
        else jdbc.update("INSERT INTO app_metadata(`key`,`value`) VALUES(?,DATE_FORMAT(UTC_TIMESTAMP(3),'%Y-%m-%d %H:%i:%s.%f')) ON DUPLICATE KEY UPDATE `value`=VALUES(`value`)",key);
        String actorId=authentication!=null&&authentication.getPrincipal() instanceof com.quizly.service.TokenService.Claims claims?claims.id():null;
        String details="reset_at="+LocalDateTime.now(reportingZone)+(season==null?"":";archivedSeason="+season.archivedSeasonNumber()+";nextSeason="+season.nextSeasonNumber()+";seasonId="+season.seasonId());
        audit.record(actorId,"ADMIN","ADMIN_RANKING_RESET",request.ranking(),request.ranking(),details);
        String message=season==null?"Top Quizzes reiniciado.":"Temporada "+season.archivedSeasonNumber()+" arquivada. Temporada "+season.nextSeasonNumber()+" iniciada.";
        return java.util.Map.of("message",message);
    }

    private List<UserRecord> userPage(int page) { return userPage(page,DEFAULT_PAGE_SIZE); }
    private List<UserRecord> userPage(int page,int size) {
        return jdbc.query("SELECT u.id,u.name,u.email,u.role,u.experience,u.equipped_border,u.equipped_font,u.created_at,(SELECT COUNT(*) FROM quizzes q WHERE q.author_id=u.id) quiz_count,(SELECT COUNT(*) FROM user_favorites f WHERE f.user_id=u.id) favorite_count,(SELECT COUNT(*) FROM quiz_attempts a WHERE a.user_id=u.id) attempt_count FROM users u ORDER BY u.created_at DESC,u.id LIMIT ? OFFSET ?",
            (rs,row)->{int xp=rs.getInt("experience");return new UserRecord(rs.getString("id"),rs.getString("name"),rs.getString("email"),rs.getString("role"),xp,Math.min(75,xp/100+1),rs.getString("equipped_border"),rs.getString("equipped_font"),rs.getInt("quiz_count"),rs.getInt("favorite_count"),rs.getInt("attempt_count"),rs.getString("created_at"));},size,offset(page,size));
    }
    private List<AttemptRecord> attemptPage(int page) { return attemptPage(page,DEFAULT_PAGE_SIZE); }
    private List<AttemptRecord> attemptPage(int page,int size) {
        return jdbc.query("SELECT a.id,a.quiz_id,a.quiz_title,a.user_id,u.name user_name,u.email user_email,a.total_score,a.correct_count,a.total_questions,a.time_spent_seconds,a.started_at,a.finished_at FROM quiz_attempts a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.started_at DESC,a.id LIMIT ? OFFSET ?",
            (rs,row)->new AttemptRecord(rs.getString("id"),rs.getString("quiz_id"),rs.getString("quiz_title"),rs.getString("user_id"),rs.getString("user_name"),rs.getString("user_email"),rs.getInt("total_score"),rs.getInt("correct_count"),rs.getInt("total_questions"),rs.getInt("time_spent_seconds"),rs.getString("started_at"),rs.getString("finished_at")),size,offset(page,size));
    }
    private List<QuizRecord> quizPage(int page) { return quizPage(page,DEFAULT_PAGE_SIZE); }
    private List<QuizRecord> quizPage(int page,int size) {
        return jdbc.query("SELECT q.id,q.title,q.category,q.difficulty,q.author_id,u.name author_name,q.published,q.approval_status,q.created_at,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id ORDER BY q.created_at DESC,q.title,q.id LIMIT ? OFFSET ?",
            (rs,row)->new QuizRecord(rs.getString("id"),rs.getString("title"),rs.getString("category"),rs.getString("difficulty"),rs.getString("author_id"),rs.getString("author_name"),rs.getInt("published")!=0,rs.getString("approval_status"),rs.getInt("question_count"),rs.getString("created_at")),size,offset(page,size));
    }
    private List<FavoriteRecord> favoritePage(int page) { return favoritePage(page,DEFAULT_PAGE_SIZE); }
    private List<FavoriteRecord> favoritePage(int page,int size) {
        return jdbc.query("SELECT f.user_id,u.name user_name,u.email user_email,f.quiz_id,q.title quiz_title,f.created_at FROM user_favorites f JOIN users u ON u.id=f.user_id JOIN quizzes q ON q.id=f.quiz_id ORDER BY f.created_at DESC,f.user_id,f.quiz_id LIMIT ? OFFSET ?",
            (rs,row)->new FavoriteRecord(rs.getString("user_id"),rs.getString("user_name"),rs.getString("user_email"),rs.getString("quiz_id"),rs.getString("quiz_title"),rs.getString("created_at")),size,offset(page,size));
    }
    private List<ReelSessionRecord> reelPage(int page) { return reelPage(page,DEFAULT_PAGE_SIZE); }
    private List<ReelSessionRecord> reelPage(int page,int size) {
        return jdbc.query("SELECT s.id,s.user_id,u.name user_name,u.email user_email,s.status,s.started_at,s.finished_at,s.total_questions,s.correct_count,s.incorrect_count,s.best_combo,s.total_experience,COALESCE((SELECT GROUP_CONCAT(category SEPARATOR ', ') FROM reel_session_categories c WHERE c.session_id=s.id),'') categories FROM reel_sessions s JOIN users u ON u.id=s.user_id ORDER BY s.started_at DESC,s.id LIMIT ? OFFSET ?",
            (rs,row)->new ReelSessionRecord(rs.getString("id"),rs.getString("user_id"),rs.getString("user_name"),rs.getString("user_email"),rs.getString("status"),rs.getString("categories"),rs.getInt("total_questions"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("best_combo"),rs.getInt("total_experience"),rs.getString("started_at"),rs.getString("finished_at")),size,offset(page,size));
    }
    private List<AdminAuditRecord> auditPage(int page) { return auditPage(page,DEFAULT_PAGE_SIZE); }
    private List<AdminAuditRecord> auditPage(int page,int size) {
        return jdbc.query("SELECT a.id,a.actor_id,u.name actor_name,u.email actor_email,a.actor_role,a.action,a.resource_type,a.resource_id,a.details,a.created_at FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?",
            (rs,row)->new AdminAuditRecord(rs.getString("id"),rs.getString("actor_id"),rs.getString("actor_name"),rs.getString("actor_email"),rs.getString("actor_role"),rs.getString("action"),rs.getString("resource_type"),rs.getString("resource_id"),rs.getString("details"),rs.getString("created_at")),size,offset(page,size));
    }

    private String normalizeAuditFilter(String filter) {
        String normalized=filter==null?"ALL":filter.trim().toUpperCase(Locale.ROOT);
        if(!List.of("ALL","ADMIN","USER","SYSTEM").contains(normalized)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Filtro de auditoria inválido");
        return normalized;
    }
    private long auditCount(String filter) {
        if("ALL".equals(filter)) return audit.count();
        Long count=jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE actor_role=?",Long.class,filter);
        return count==null?0:count;
    }
    private List<AdminAuditRecord> auditPage(int page,int size,String filter) {
        if("ALL".equals(filter)) return auditPage(page,size);
        return jdbc.query("SELECT a.id,a.actor_id,u.name actor_name,u.email actor_email,a.actor_role,a.action,a.resource_type,a.resource_id,a.details,a.created_at FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE a.actor_role=? ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?",
            (rs,row)->new AdminAuditRecord(rs.getString("id"),rs.getString("actor_id"),rs.getString("actor_name"),rs.getString("actor_email"),rs.getString("actor_role"),rs.getString("action"),rs.getString("resource_type"),rs.getString("resource_id"),rs.getString("details"),rs.getString("created_at")),filter,size,offset(page,size));
    }

    @GetMapping("/audit")
    @Operation(summary = "Consultar a auditoria de todas as contas")
    public PageResult<AdminAuditRecord> auditLog(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size) {
        int pageSize=Math.max(1,Math.min(size,100));
        return paged(p->auditPage(p,pageSize),page,pageSize,audit.count());
    }

    @GetMapping("/attempts/{id}")
    @Operation(summary = "Consultar respostas de uma tentativa")
    public AttemptDetail attemptDetail(@org.springframework.web.bind.annotation.PathVariable String id) {
        List<AttemptRecord> attempts=jdbc.query(
            "SELECT a.id,a.quiz_id,a.quiz_title,a.user_id,u.name user_name,u.email user_email,a.total_score,a.correct_count,a.total_questions,a.time_spent_seconds,a.started_at,a.finished_at FROM quiz_attempts a LEFT JOIN users u ON u.id=a.user_id WHERE a.id=?",
            (rs,row)->new AttemptRecord(rs.getString("id"),rs.getString("quiz_id"),rs.getString("quiz_title"),rs.getString("user_id"),rs.getString("user_name"),rs.getString("user_email"),rs.getInt("total_score"),rs.getInt("correct_count"),rs.getInt("total_questions"),rs.getInt("time_spent_seconds"),rs.getString("started_at"),rs.getString("finished_at")),id);
        if(attempts.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Tentativa não encontrada");
        List<AnswerRecord> answers=jdbc.query(
            "SELECT aa.id,aa.question_id,aa.selected_option_id,aa.question_text,aa.selected_answer,aa.correct_answer,aa.is_correct,aa.time_taken_seconds,aa.explanation FROM attempt_answers aa LEFT JOIN questions q ON q.id=aa.question_id WHERE aa.attempt_id=? ORDER BY COALESCE(q.order_index,2147483647),aa.id",
            (rs,row)->new AnswerRecord(rs.getString("id"),rs.getString("question_id"),rs.getString("selected_option_id"),rs.getString("question_text"),rs.getString("selected_answer"),rs.getString("correct_answer"),rs.getInt("is_correct")!=0,rs.getInt("time_taken_seconds"),rs.getString("explanation")),id);
        return new AttemptDetail(attempts.get(0),answers);
    }

    @GetMapping("/reels/sessions/{id}")
    @Operation(summary = "Consultar respostas de uma sessão Reel")
    public ReelDetail reelDetail(@org.springframework.web.bind.annotation.PathVariable String id) {
        List<ReelSessionRecord> sessions=reelSessions(id);
        if(sessions.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Sessão Reel não encontrada");
        List<ReelAnswerRecord> answers=jdbc.query("SELECT id,quiz_id,question_id,question_text,selected_answer,correct_answer,is_correct,combo_after,xp_awarded,time_taken_seconds,explanation,answered_at FROM reel_answers WHERE session_id=? ORDER BY answered_at,id",
            (rs,row)->new ReelAnswerRecord(rs.getString("id"),rs.getString("quiz_id"),rs.getString("question_id"),rs.getString("question_text"),rs.getString("selected_answer"),rs.getString("correct_answer"),rs.getInt("is_correct")!=0,rs.getInt("combo_after"),rs.getInt("xp_awarded"),rs.getInt("time_taken_seconds"),rs.getString("explanation"),rs.getString("answered_at")),id);
        return new ReelDetail(sessions.get(0),answers);
    }

    private List<ReelSessionRecord> reelSessions(String id) {
        return jdbc.query("SELECT s.id,s.user_id,u.name user_name,u.email user_email,s.status,s.started_at,s.finished_at,s.total_questions,s.correct_count,s.incorrect_count,s.best_combo,s.total_experience,COALESCE((SELECT GROUP_CONCAT(category SEPARATOR ', ') FROM reel_session_categories c WHERE c.session_id=s.id),'') categories FROM reel_sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?",
            (rs,row)->new ReelSessionRecord(rs.getString("id"),rs.getString("user_id"),rs.getString("user_name"),rs.getString("user_email"),rs.getString("status"),rs.getString("categories"),rs.getInt("total_questions"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("best_combo"),rs.getInt("total_experience"),rs.getString("started_at"),rs.getString("finished_at")),id);
    }

    private int count(String sql) {
        Integer result=jdbc.queryForObject(sql,Integer.class);
        return result==null?0:result;
    }

    private record DateRange(String start,String end) {}

    private DateRange dateRange(LocalDate day) {
        return new DateRange(sqlTimestamp(day.atStartOfDay(reportingZone).toInstant()),sqlTimestamp(day.plusDays(1).atStartOfDay(reportingZone).toInstant()));
    }

    private String sqlTimestamp(Instant instant) {
        return LocalDateTime.ofInstant(instant,ZoneOffset.UTC).format(SQL_TIMESTAMP);
    }

    private long countLong(String sql,Object... args) {
        Long result=jdbc.queryForObject(sql,Long.class,args);
        return result==null?0:result;
    }

    private List<DailyActivity> activityByDay() {
        LocalDate today=LocalDate.now(reportingZone);
        List<DailyActivity> rows=new java.util.ArrayList<>();
        for(int offset=6;offset>=0;offset--) {
            LocalDate day=today.minusDays(offset);
            DateRange range=dateRange(day);
            DailyActivity row=jdbc.queryForObject("""
                SELECT
                  COALESCE(SUM(CASE WHEN action='ACCOUNT_CREATED' THEN 1 ELSE 0 END),0) registrations,
                  COALESCE(SUM(CASE WHEN action IN ('QUIZ_ANSWER_CORRECT','QUIZ_ANSWER_INCORRECT','REEL_ANSWER_CORRECT','REEL_ANSWER_INCORRECT') THEN 1 ELSE 0 END),0) answers,
                  COALESCE(SUM(CASE WHEN action IN ('QUIZ_ANSWER_CORRECT','REEL_ANSWER_CORRECT') THEN 1 ELSE 0 END),0) correct_answers,
                  COALESCE(SUM(CASE WHEN action IN ('QUIZ_ANSWER_INCORRECT','REEL_ANSWER_INCORRECT') THEN 1 ELSE 0 END),0) incorrect_answers
                FROM audit_logs WHERE created_at>=? AND created_at<?
                """,(rs,rowNumber)->new DailyActivity(day.toString(),rs.getLong("registrations"),rs.getLong("answers"),rs.getLong("correct_answers"),rs.getLong("incorrect_answers")),range.start(),range.end());
            long actualRegistrations=countLong("SELECT COUNT(*) FROM users WHERE created_at>=? AND created_at<?",range.start(),range.end());
            rows.add(new DailyActivity(row.date(),actualRegistrations,row.answers(),row.correctAnswers(),row.incorrectAnswers()));
        }
        return rows;
    }

    private List<CategoryPerformance> categoryPerformance() {
        LocalDate today=LocalDate.now(reportingZone);
        DateRange period=new DateRange(dateRange(today.minusDays(6)).start(),dateRange(today).end());
        List<CategoryPerformance> measured=jdbc.query("""
            SELECT q.category,
              COALESCE(SUM(CASE WHEN a.action IN ('QUIZ_ANSWER_CORRECT','REEL_ANSWER_CORRECT') THEN 1 ELSE 0 END),0) correct_answers,
              COALESCE(SUM(CASE WHEN a.action IN ('QUIZ_ANSWER_INCORRECT','REEL_ANSWER_INCORRECT') THEN 1 ELSE 0 END),0) incorrect_answers
            FROM quizzes q
            LEFT JOIN questions question ON question.quiz_id=q.id
            LEFT JOIN audit_logs a ON a.resource_type='QUESTION' AND a.resource_id=question.id
              AND a.action IN ('QUIZ_ANSWER_CORRECT','QUIZ_ANSWER_INCORRECT','REEL_ANSWER_CORRECT','REEL_ANSWER_INCORRECT')
              AND a.created_at>=? AND a.created_at<?
            WHERE q.category IS NOT NULL AND TRIM(q.category)<>''
            GROUP BY q.category
            ORDER BY q.category
            """,(rs,row)->new CategoryPerformance(rs.getString("category"),rs.getLong("correct_answers"),rs.getLong("incorrect_answers")),period.start(),period.end());
        java.util.TreeMap<String,CategoryPerformance> categories=new java.util.TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        measured.forEach(item->categories.put(item.category(),item));
        jdbc.query("SELECT name FROM quiz_categories ORDER BY name",(rs,row)->rs.getString("name"))
            .forEach(name->categories.putIfAbsent(name,new CategoryPerformance(name,0,0)));
        return List.copyOf(categories.values());
    }
}



