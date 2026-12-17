package com.quizly.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;

@RestController
@RequestMapping("/api/groups/rooms")
public class GroupLearningController {
    public record CreateRequest(@NotBlank @Size(min=2,max=80) String name,
                                @Pattern(regexp="QUIZ|TRAIL|REEL|TRYHARD") String mode,
                                @Pattern(regexp="COOP|DUEL|TEAMS|FREE_FOR_ALL") String competitionType,
                                @jakarta.validation.constraints.Min(2) @jakarta.validation.constraints.Max(12) Integer minimumPlayers,
                                @Size(max=10) List<@NotBlank @Size(max=80) String> quizIds,
                                @Size(max=10) List<@NotBlank @Size(max=60) String> categories,
                                @jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(30) Integer questionCount) {}
    public record JoinRequest(@NotBlank @Size(max=16) String code,@jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(2) Integer teamNo) {}
    public record MovePlayerRequest(@jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(2) Integer teamNo) {}
    public record KickVoteRequest(@NotBlank String targetUserId) {}
    public record AnswerRequest(@NotBlank String selectedOptionId) {}
    public record SelectionRequest(@NotBlank String selectedOptionId) {}
    public record SendMessageRequest(@NotBlank @Size(max=500) String content,
                                     @jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(2) Integer teamNo) {}
    public record SwitchRequestInput(@NotBlank String targetUserId) {}
    public record SkillRequest(String skillCode,String targetUserId) {}
    public record SwitchDecision(@jakarta.validation.constraints.NotNull Boolean accept) {}
    public record Player(String userId,String name,String avatarDataUrl,int order,int score,int correctAnswers,int incorrectAnswers,
                         boolean guardianUsed,boolean guardianActive,boolean seatSwitchUsed,boolean isCurrentTurn,int teamNo,
                         int kickVotes,boolean hasVoted,long responseTimeMs) {}
    public record TeamScore(int teamNo,int score,int correctAnswers,int incorrectAnswers,int players,long responseTimeMs) {}
    public record MatchPlayerResult(String userId,String playerName,int teamNo,int score,int correctAnswers,int incorrectAnswers,long responseTimeMs) {}
    public record Option(String id,String text) {}
    public record Question(String quizTitle,String category,String text,List<Option> options,String selectedOptionId) {}
    public record Feedback(String playerName,String status,String correctAnswer,String explanation) {}
    public record SwitchRequestView(String id,String requesterUserId,String requesterName,String targetUserId,String targetName,String status) {}
    public record RoomEvent(String id,String playerName,String message,String createdAt,String eventType) {}
    public record ChatMessage(String id,String authorId,String authorName,String content,String createdAt,Integer teamNo) {}
    public record RoomView(String id,String code,String name,String mode,String competitionType,int minimumPlayers,List<String> quizIds,List<String> categories,int questionLimit,String status,String hostUserId,int questionNumber,
                           int totalQuestions,String currentTurnUserId,long turnStartedAtMs,Question currentQuestion,Feedback lastFeedback,
                           List<Player> players,List<TeamScore> teamScores,List<SwitchRequestView> switchRequests,List<RoomEvent> events,List<ChatMessage> messages,List<String> usedSkills,List<String> hiddenOptionIds) {}
    public record LobbyRoomSummary(String id,String code,String name,String hostName,String mode,String competitionType,
                                   String status,int playerCount,int maxPlayers,int minimumPlayers,int questionNumber,
                                   int totalQuestions,boolean isMember) {}
    private record RoomRow(String id,String accessCode,String name,String hostUserId,String mode,String quizIds,String categories,
                           int questionLimit,String status,int questionNumber,int totalQuestions,int currentTurnOrder,String competitionType,int minimumPlayers) {}
    private record QuestionRef(String quizId,String questionId) {}
    private record QuestionMaterial(String quizTitle,String category,String text,String explanation,String correctAnswer,List<Option> options) {}
    private static final TypeReference<List<String>> STRING_LIST=new TypeReference<>(){};

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final AuditRepository audit;
    private volatile Boolean mySqlDatabase;

    public GroupLearningController(JdbcTemplate jdbc,ObjectMapper json,AuditRepository audit) { this.jdbc=jdbc;this.json=json;this.audit=audit; }

    @GetMapping
    public List<LobbyRoomSummary> listRooms(Authentication authentication) {
        String userId=claims(authentication).id();
        return jdbc.query("""
            SELECT r.id,r.access_code,r.name,COALESCE(u.name,'Anfitrião') AS host_name,
                   r.mode,r.competition_type,r.status,r.minimum_players,
                   r.question_number,r.total_questions,
                   COUNT(p.user_id) AS player_count,
                   MAX(CASE WHEN p.user_id=? THEN 1 ELSE 0 END) AS is_member
            FROM group_rooms r
            LEFT JOIN users u ON u.id=r.host_user_id
            LEFT JOIN group_room_players p ON p.room_id=r.id
            WHERE r.status IN ('LOBBY','PLAYING')
            GROUP BY r.id,r.access_code,r.name,u.name,r.mode,r.competition_type,r.status,
                     r.minimum_players,r.question_number,r.total_questions,r.created_at
            HAVING COUNT(p.user_id)>0
               AND COUNT(p.user_id)<(CASE WHEN r.competition_type='DUEL' THEN 2 ELSE 12 END)
            ORDER BY CASE WHEN r.status='LOBBY' THEN 0 ELSE 1 END,r.created_at DESC
            """,
            (rs,n)->{
                String competitionType=rs.getString("competition_type");
                int maxPlayers="DUEL".equals(competitionType)?2:12;
                return new LobbyRoomSummary(
                    rs.getString("id"),rs.getString("access_code"),rs.getString("name"),
                    rs.getString("host_name"),rs.getString("mode"),competitionType,
                    rs.getString("status"),rs.getInt("player_count"),maxPlayers,
                    rs.getInt("minimum_players"),rs.getInt("question_number"),
                    rs.getInt("total_questions"),rs.getInt("is_member")!=0);
            },
            userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public RoomView create(@Valid @RequestBody CreateRequest request,Authentication authentication) {
        String userId=claims(authentication).id();
        String mode=request.mode()==null?"QUIZ":request.mode();
        String competitionType=request.competitionType()==null?"COOP":request.competitionType();
        int minimumPlayers=request.minimumPlayers()==null?2:request.minimumPlayers();
        List<String> quizIds=clean(request.quizIds()),categories=clean(request.categories());
        validateRoomConfig(mode,competitionType,minimumPlayers,request.questionCount(),quizIds,categories);
        String id=UUID.randomUUID().toString();
        String code;
        do { code=UUID.randomUUID().toString().replace("-","").substring(0,8).toUpperCase(); }
        while(!jdbc.queryForList("SELECT access_code FROM group_rooms WHERE access_code=?",String.class,code).isEmpty());
        Map<String,Object> account=account(userId);
        int questionLimit=request.questionCount()==null?10:request.questionCount();
        jdbc.update("INSERT INTO group_rooms(id,access_code,name,host_user_id,mode,quiz_ids,categories,question_limit,competition_type,minimum_players) VALUES(?,?,?,?,?,?,?,?,?,?)",
            id,code,request.name().trim(),userId,mode,write(quizIds),write(categories),questionLimit,competitionType,minimumPlayers);
        jdbc.update("INSERT INTO group_room_players(room_id,user_id,player_name,avatar_data_url,order_index) VALUES(?,?,?,?,0)",id,userId,account.get("name"),account.get("avatar_data_url"));
        return view(requireRoom(code),userId);
    }

    @PatchMapping("/{code}/replay")
    @Transactional
    public RoomView replay(@PathVariable String code,@Valid @RequestBody CreateRequest request,Authentication authentication) {
        return configureExistingRoom(code,request,authentication,true);
    }

    @PatchMapping("/{code}/settings")
    @Transactional
    public RoomView updateSettings(@PathVariable String code,@Valid @RequestBody CreateRequest request,Authentication authentication) {
        return configureExistingRoom(code,request,authentication,false);
    }

    private RoomView configureExistingRoom(String code,CreateRequest request,Authentication authentication,boolean requireFinished) {
        TokenService.Claims actor=claims(authentication);RoomRow room=requireRoom(code);requireMember(room.id(),actor.id());requireHost(room,actor.id());
        if(requireFinished&&!"FINISHED".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida precisa terminar antes de configurar outra rodada");
        if("PLAYING".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Aguarde o fim da partida para alterar as configurações da sala");
        String mode=request.mode()==null?room.mode():request.mode();
        String competitionType=request.competitionType()==null?room.competitionType():request.competitionType();
        int minimumPlayers=request.minimumPlayers()==null?room.minimumPlayers():request.minimumPlayers();
        List<String> quizIds=clean(request.quizIds()),categories=clean(request.categories());
        validateRoomConfig(mode,competitionType,minimumPlayers,request.questionCount(),quizIds,categories);
        List<String> playerIds=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? ORDER BY order_index",String.class,room.id());
        if("DUEL".equals(competitionType)&&playerIds.size()>2) throw bad("O duelo 1×1 aceita no máximo 2 jogadores; há "+playerIds.size()+" na sala");
        int questionLimit=request.questionCount()==null?10:request.questionCount();
        boolean wasFinished="FINISHED".equals(room.status());
        jdbc.update("UPDATE group_rooms SET name=?,mode=?,quiz_ids=?,categories=?,question_limit=?,competition_type=?,minimum_players=?,status='LOBBY',question_number=0,total_questions=0,current_turn_order=0 WHERE id=?",
            request.name().trim(),mode,write(quizIds),write(categories),questionLimit,competitionType,minimumPlayers,room.id());
        if(wasFinished) {
            jdbc.update("DELETE FROM group_room_questions WHERE room_id=?",room.id());
            jdbc.update("DELETE FROM group_room_switch_requests WHERE room_id=?",room.id());
            jdbc.update("DELETE FROM group_room_player_skills WHERE room_id=?",room.id());
            jdbc.update("UPDATE group_room_players SET score=0,correct_count=0,incorrect_count=0,response_time_ms=0,guardian_used=0,guardian_active=0,seat_switch_used=0 WHERE room_id=?",room.id());
            jdbc.update("DELETE FROM group_room_kick_votes WHERE room_id=?",room.id());
        }
        if("COOP".equals(competitionType)||"FREE_FOR_ALL".equals(competitionType)) {
            jdbc.update("UPDATE group_room_players SET team_no=1 WHERE room_id=?",room.id());
        } else if(wasFinished||!competitionType.equals(room.competitionType())) {
            for(int index=0;index<playerIds.size();index++) {
                jdbc.update("UPDATE group_room_players SET team_no=? WHERE room_id=? AND user_id=?",index%2+1,room.id(),playerIds.get(index));
            }
        }
        String playerName=String.valueOf(account(actor.id()).get("name"));
        String eventMessage=wasFinished?playerName+" configurou uma nova partida.":playerName+" personalizou as configurações da sala.";
        String auditAction=wasFinished?"GROUP_ROOM_REPLAY_CONFIGURED":"GROUP_ROOM_SETTINGS_UPDATED";
        jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),playerName,eventMessage);
        audit.record(actor.id(),actor.role(),auditAction,"GROUP_ROOM",room.id(),"mode="+mode+";competition="+competitionType);
        return view(requireRoom(room.accessCode()),actor.id());
    }

    private void validateRoomConfig(String mode,String competitionType,int minimumPlayers,Integer questionCount,List<String> quizIds,List<String> categories) {
        validateQuestionLimit(mode,questionCount);
        if("DUEL".equals(competitionType)&&minimumPlayers!=2) throw bad("O duelo precisa de exatamente dois jogadores");
        if("QUIZ".equals(mode)&&(quizIds.isEmpty()||quizIds.size()>10||!categories.isEmpty())) throw bad("Selecione de 1 a 10 quizzes para a sala");
        if("TRAIL".equals(mode)&&(quizIds.size()<2||!categories.isEmpty())) throw bad("Selecione de 2 a 10 quizzes para a trilha");
        if(("REEL".equals(mode)||"TRYHARD".equals(mode))&&(categories.isEmpty()||!quizIds.isEmpty())) throw bad("Selecione ao menos uma matéria para a partida");
    }

    @PostMapping("/join")
    @Transactional
    public RoomView join(@Valid @RequestBody JoinRequest request,Authentication authentication) {
        String userId=claims(authentication).id(); RoomRow room=requireRoom(request.code());
        if(!jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),userId).isEmpty()) return view(room,userId);
        if(!"LOBBY".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida já começou e não aceita novos jogadores");
        int players=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=?",Integer.class,room.id());
        int maxPlayers="DUEL".equals(room.competitionType())?2:12;
        if(players>=maxPlayers) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta sala já atingiu o limite de jogadores");
        int teamNo;
        if("DUEL".equals(room.competitionType())) teamNo=2;
        else if("TEAMS".equals(room.competitionType())) {
            int redPlayers=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=1",Integer.class,room.id());
            int bluePlayers=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=2",Integer.class,room.id());
            teamNo=redPlayers<=bluePlayers?1:2;
        } else teamNo=1;
        Map<String,Object> account=account(userId);
        jdbc.update("INSERT INTO group_room_players(room_id,user_id,player_name,avatar_data_url,order_index,team_no) VALUES(?,?,?,?,?,?)",room.id(),userId,account.get("name"),account.get("avatar_data_url"),players,teamNo);
        if("TEAMS".equals(room.competitionType())) {
            String side=teamNo==1?"vermelha":"azul";
            jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),account.get("name"),account.get("name")+" entrou na equipe "+side+".");
        }
        return view(requireRoom(room.accessCode()),userId);
    }

    @GetMapping("/{code}")
    @Transactional
    public RoomView get(@PathVariable String code,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);RoomRow room=requireRoom(code);requireRoomAccess(room,actor);
        jdbc.update("UPDATE group_room_players SET last_active_at=? WHERE room_id=? AND user_id=?",activeTimestamp(),room.id(),actor.id());
        expireInactivePlayers(room.accessCode());
        room=requireRoom(room.accessCode());requireRoomAccess(room,actor);
        return view(room,actor.id());
    }

    @Scheduled(initialDelay=30000,fixedDelay=30000)
    @Transactional
    public void removeInactivePlayers() {
        List<String> codes=jdbc.queryForList("SELECT access_code FROM group_rooms WHERE status IN ('LOBBY','PLAYING')",String.class);
        for(String code:codes) expireInactivePlayers(code);
    }

    private void expireInactivePlayers(String code) {
        List<Map<String,Object>> candidates=jdbc.queryForList("SELECT p.user_id,p.player_name,p.last_active_at FROM group_room_players p JOIN group_rooms r ON r.id=p.room_id WHERE r.access_code=? AND r.status IN ('LOBBY','PLAYING')",code);
        Instant cutoff=Instant.now().minus(Duration.ofMinutes(5));
        for(Map<String,Object> candidate:candidates) {
            Object lastActive=candidate.get("last_active_at");
            Instant lastActiveAt=toInstant(lastActive);
            if(lastActiveAt==null||!lastActiveAt.isBefore(cutoff)) continue;
            try {
                RoomRow room=requireRoom(code);
                List<String> stillInactive=jdbc.query("SELECT CAST(last_active_at AS CHAR) FROM group_room_players WHERE room_id=? AND user_id=?",(rs,row)->rs.getString(1),room.id(),candidate.get("user_id"));
                Instant currentActivity=stillInactive.isEmpty()?null:toInstant(stillInactive.get(0));
                if(currentActivity==null||!currentActivity.isBefore(cutoff)) continue;
                String playerId=String.valueOf(candidate.get("user_id")),playerName=String.valueOf(candidate.get("player_name"));
                removePlayerFromRoom(room,playerId);
                if(!jdbc.queryForList("SELECT id FROM group_rooms WHERE id=?",String.class,room.id()).isEmpty())
                    jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),playerName,playerName+" foi removido automaticamente após 5 minutos de inatividade.");
            } catch(ResponseStatusException ignored) { return; }
        }
    }

    private Instant toInstant(Object value) {
        if(value instanceof Timestamp timestamp) return timestamp.toInstant();
        if(value instanceof java.util.Date date) return date.toInstant();
        if(value instanceof String text) {
            try { return Instant.parse(text.contains("T")?text:text.replace(' ','T')+"Z"); }
            catch(java.time.format.DateTimeParseException ignored) { return null; }
        }
        return null;
    }

    private Object activeTimestamp() {
        if(mySqlDatabase==null) {
            synchronized(this) {
                if(mySqlDatabase==null) {
                    try(java.sql.Connection connection=jdbc.getDataSource().getConnection()) { mySqlDatabase=connection.getMetaData().getDatabaseProductName().toLowerCase(java.util.Locale.ROOT).contains("mysql"); }
                    catch(java.sql.SQLException exception) { throw new IllegalStateException("Não foi possível validar a data de atividade da sala",exception); }
                }
            }
        }
        return Boolean.TRUE.equals(mySqlDatabase)?Timestamp.from(Instant.now()):Instant.now().toString();
    }

    @PatchMapping("/{code}/players/{playerId}/team")
    @Transactional
    public RoomView movePlayer(@PathVariable String code,@PathVariable String playerId,@Valid @RequestBody MovePlayerRequest request,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);requireAdmin(actor);RoomRow room=requireRoom(code);
        if(!"LOBBY".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Os lados só podem ser reorganizados antes do início da partida");
        if(!"DUEL".equals(room.competitionType())&&!"TEAMS".equals(room.competitionType())) throw bad("Este formato não possui lados de equipe");
        requireMember(room.id(),playerId);int teamNo=request.teamNo()==null?0:request.teamNo();
        if(teamNo<1||teamNo>2) throw bad("Selecione um lado válido");
        int currentTeam=jdbc.queryForObject("SELECT team_no FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),playerId);
        if(currentTeam==teamNo) return view(room,actor.id());
        if("DUEL".equals(room.competitionType())&&jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=?",Integer.class,room.id(),teamNo)>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"O lado escolhido já tem um jogador");
        if("TEAMS".equals(room.competitionType())&&jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=?",Integer.class,room.id(),teamNo)>=6) throw new ResponseStatusException(HttpStatus.CONFLICT,"Este lado já atingiu o limite de 6 jogadores");
        String playerName=jdbc.queryForObject("SELECT player_name FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),playerId);
        String side="DUEL".equals(room.competitionType())?"Jogador ":"Equipe ";
        jdbc.update("UPDATE group_room_players SET team_no=? WHERE room_id=? AND user_id=?",teamNo,room.id(),playerId);
        String adminName=account(actor.id()).get("name").toString();
        jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),adminName,adminName+" moveu "+playerName+" para "+side+teamNo+".");
        audit.record(actor.id(),actor.role(),"GROUP_PLAYER_MOVED","GROUP_ROOM",room.id(),"player="+playerId+";team="+teamNo);
        return view(requireRoom(room.accessCode()),actor.id());
    }

    @PatchMapping("/{code}/my-team")
    @Transactional
    public RoomView changeMyTeam(@PathVariable String code,@Valid @RequestBody MovePlayerRequest request,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);RoomRow room=requireRoom(code);requireMember(room.id(),actor.id());
        if(!"TEAMS".equals(room.competitionType())) throw bad("A troca de equipe está disponível apenas em partidas Grupo vs grupo");
        if(!"LOBBY".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Você só pode trocar de equipe antes do início da partida");
        int targetTeam=request.teamNo()==null?0:request.teamNo();
        if(targetTeam<1||targetTeam>2) throw bad("Selecione uma equipe válida");
        int currentTeam=jdbc.queryForObject("SELECT team_no FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),actor.id());
        if(currentTeam==targetTeam) return view(room,actor.id());
        String playerName=jdbc.queryForObject("SELECT player_name FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),actor.id());
        int targetSize=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=?",Integer.class,room.id(),targetTeam);
        if(targetSize>=6) throw new ResponseStatusException(HttpStatus.CONFLICT,"A outra equipe já atingiu o limite de 6 jogadores");
        String side=targetTeam==1?"vermelha":"azul";
        jdbc.update("UPDATE group_room_players SET team_no=? WHERE room_id=? AND user_id=?",targetTeam,room.id(),actor.id());
        jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),playerName,playerName+" mudou para a equipe "+side+".");
        audit.record(actor.id(),actor.role(),"GROUP_TEAM_CHANGED","GROUP_ROOM",room.id(),"team="+targetTeam);
        return view(requireRoom(room.accessCode()),actor.id());
    }

    @PostMapping("/{code}/kick-votes")
    @Transactional
    public RoomView voteToKick(@PathVariable String code,@Valid @RequestBody KickVoteRequest request,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);RoomRow room=requireRoom(code);requireMember(room.id(),actor.id());requireMember(room.id(),request.targetUserId());
        if("FINISHED".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida já terminou");
        if(actor.id().equals(request.targetUserId())) throw bad("Você não pode votar para expulsar a si mesmo");
        String voterName=String.valueOf(account(actor.id()).get("name"));
        String targetName=jdbc.queryForObject("SELECT player_name FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),request.targetUserId());
        Integer previousVote=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_kick_votes WHERE room_id=? AND voter_user_id=? AND target_user_id=?",Integer.class,room.id(),actor.id(),request.targetUserId());
        if(previousVote==null||previousVote==0) {
            try { jdbc.update("INSERT INTO group_room_kick_votes(room_id,voter_user_id,target_user_id) VALUES(?,?,?)",room.id(),actor.id(),request.targetUserId()); }
            catch(org.springframework.dao.DuplicateKeyException ignored) { /* Another request from this player already counted the vote. */ }
        }
        int votes=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_kick_votes WHERE room_id=? AND target_user_id=?",Integer.class,room.id(),request.targetUserId());
        int eligible=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND user_id<>?",Integer.class,room.id(),request.targetUserId());
        if(eligible<2) throw bad("A votação precisa de pelo menos três jogadores na sala");
        int required=eligible/2+1;
        if(votes>=required) {
            jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),voterName,targetName+" foi expulso da sala por votação dos jogadores.");
            audit.record(actor.id(),actor.role(),"GROUP_PLAYER_KICK_VOTED","GROUP_ROOM",room.id(),"target="+request.targetUserId()+";votes="+votes+";required="+required);
            removePlayerFromRoom(room,request.targetUserId());
        } else {
            jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),voterName,voterName+" votou para expulsar "+targetName+" ("+votes+"/"+required+" votos).");
        }
        if(jdbc.queryForList("SELECT id FROM group_rooms WHERE id=?",String.class,room.id()).isEmpty()) throw new ResponseStatusException(HttpStatus.GONE,"A sala foi encerrada");
        return view(requireRoom(room.accessCode()),actor.id());
    }

    @DeleteMapping("/{code}/players/{playerId}")
    @Transactional
    public Map<String,Object> removePlayer(@PathVariable String code,@PathVariable String playerId,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);requireAdmin(actor);RoomRow room=requireRoom(code);requireMember(room.id(),playerId);
        String playerName=jdbc.queryForObject("SELECT player_name FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),playerId);
        audit.record(actor.id(),actor.role(),"GROUP_PLAYER_REMOVED","GROUP_ROOM",room.id(),"player="+playerId);
        removePlayerFromRoom(room,playerId);
        if(jdbc.queryForList("SELECT id FROM group_rooms WHERE id=?",String.class,room.id()).isEmpty()) return Map.of("roomClosed",true);
        String adminName=account(actor.id()).get("name").toString();
        jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message) VALUES(?,?,?,?)",UUID.randomUUID().toString(),room.id(),adminName,adminName+" removeu "+playerName+" da sala.");
        return Map.of("room",view(requireRoom(room.accessCode()),actor.id()));
    }

    @PostMapping("/{code}/messages")
    @Transactional
    public RoomView sendMessage(@PathVariable String code,@Valid @RequestBody SendMessageRequest request,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        if("FINISHED".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"O chat foi encerrado junto com a partida");
        Map<String,Object> account=account(userId);
        String content=request.content().strip();
        if(content.isBlank()||content.length()>500) throw bad("A mensagem deve ter de 1 a 500 caracteres");
        if("TEAMS".equals(room.competitionType())&&request.teamNo()==null) throw bad("Selecione o chat da sua equipe para enviar uma mensagem");
        if(request.teamNo()!=null) {
            Integer authorTeam=jdbc.queryForObject("SELECT team_no FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),userId);
            if(!request.teamNo().equals(authorTeam)) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Você só pode enviar mensagens no chat da sua equipe");
        }
        jdbc.update("INSERT INTO group_room_messages(id,room_id,author_id,author_name,content,team_no) VALUES(?,?,?,?,?,?)",UUID.randomUUID().toString(),room.id(),userId,account.get("name"),content,request.teamNo());
        return view(requireRoom(room.accessCode()),userId);
    }

    @PostMapping("/{code}/wait-host")
    @Transactional
    public RoomView notifyHostWaiting(@PathVariable String code,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);RoomRow room=requireRoom(code);requireMember(room.id(),actor.id());
        if(!"FINISHED".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"O anfitrião só pode ser avisado depois que a partida terminar");
        if(room.hostUserId().equals(actor.id())) throw bad("O anfitrião não pode enviar um aviso para si mesmo");
        String playerName=String.valueOf(account(actor.id()).get("name"));
        String message=playerName+" está aguardando o anfitrião para jogar novamente.";
        jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message,event_type) VALUES(?,?,?,?,'WAITING')",UUID.randomUUID().toString(),room.id(),playerName,message);
        return view(requireRoom(room.accessCode()),actor.id());
    }

    @DeleteMapping("/{code}/leave")
    @Transactional
    public Map<String,Boolean> leave(@PathVariable String code,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        removePlayerFromRoom(room,userId);
        return Map.of("left",true);
    }

    private void removePlayerFromRoom(RoomRow room,String userId) {
        List<String> ordered=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? ORDER BY order_index",String.class,room.id());
        List<String> remaining=ordered.stream().filter(id->!id.equals(userId)).toList();
        if(remaining.isEmpty()) { jdbc.update("DELETE FROM group_rooms WHERE id=?",room.id());return; }
        String activeTurnUser="";
        if("PLAYING".equals(room.status())) {
            activeTurnUser=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND order_index=?",String.class,room.id(),room.currentTurnOrder()).stream().findFirst().orElse("");
            if(activeTurnUser.equals(userId)) {
                if("DUEL".equals(room.competitionType())||"TEAMS".equals(room.competitionType())) {
                    List<Integer> team=jdbc.queryForList("SELECT team_no FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),userId);
                    if(!team.isEmpty()) activeTurnUser=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND team_no<>? ORDER BY CASE WHEN order_index>? THEN 0 ELSE 1 END,order_index LIMIT 1",String.class,room.id(),team.get(0),room.currentTurnOrder()).stream().findFirst().orElse("");
                }
                if(activeTurnUser.isBlank()||activeTurnUser.equals(userId)) { int leavingIndex=ordered.indexOf(userId);activeTurnUser=ordered.get((leavingIndex+1)%ordered.size()); }
            }
        }
        jdbc.update("DELETE FROM group_room_switch_requests WHERE room_id=? AND (requester_user_id=? OR target_user_id=?)",room.id(),userId,userId);
        jdbc.update("DELETE FROM group_room_kick_votes WHERE room_id=? AND (voter_user_id=? OR target_user_id=?)",room.id(),userId,userId);
        jdbc.update("DELETE FROM group_room_players WHERE room_id=? AND user_id=?",room.id(),userId);
        List<String> survivors=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? ORDER BY order_index",String.class,room.id());
        for(int i=0;i<survivors.size();i++) jdbc.update("UPDATE group_room_players SET order_index=? WHERE room_id=? AND user_id=?",-1000-i,room.id(),survivors.get(i));
        for(int i=0;i<survivors.size();i++) jdbc.update("UPDATE group_room_players SET order_index=? WHERE room_id=? AND user_id=?",i,room.id(),survivors.get(i));
        String nextHost=room.hostUserId().equals(userId)?survivors.get(0):room.hostUserId();
        jdbc.update("UPDATE group_rooms SET host_user_id=? WHERE id=?",nextHost,room.id());
        if("PLAYING".equals(room.status())) {
            List<Integer> nextOrder=jdbc.queryForList("SELECT order_index FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),activeTurnUser);
            if(!nextOrder.isEmpty()) jdbc.update("UPDATE group_rooms SET current_turn_order=? WHERE id=?",nextOrder.get(0),room.id());
        }
    }

    @PostMapping("/{code}/start")
    @Transactional
    public RoomView start(@PathVariable String code,Authentication authentication) {
        String userId=claims(authentication).id(); RoomRow room=requireRoom(code); requireMember(room.id(),userId); requireHost(room,userId);
        if(!"LOBBY".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta sala já foi iniciada");
        int members=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=?",Integer.class,room.id());
        if(members<room.minimumPlayers()) throw bad("A sala precisa de pelo menos "+room.minimumPlayers()+" jogadores para começar");
        if("DUEL".equals(room.competitionType())&&members!=2) throw bad("O duelo precisa ter exatamente dois jogadores");
        if("TEAMS".equals(room.competitionType())) {
            int first=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=1",Integer.class,room.id());
            int second=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=? AND team_no=2",Integer.class,room.id());
            if(first<2||second<2) throw bad("Cada equipe precisa ter pelo menos dois jogadores");
        }
        List<QuestionRef> questions=new ArrayList<>();
        if("QUIZ".equals(room.mode())||"TRAIL".equals(room.mode())) {
            for(String quizId:read(room.quizIds())) {
                List<QuestionRef> found=jdbc.query("SELECT q.id question_id,q.quiz_id FROM questions q JOIN quizzes z ON z.id=q.quiz_id WHERE q.quiz_id=? AND z.published=1 ORDER BY q.order_index,q.id",(rs,n)->new QuestionRef(rs.getString("quiz_id"),rs.getString("question_id")),quizId);
                if(found.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Um dos quizzes escolhidos não está mais publicado");
                questions.addAll(found);
            }
        } else {
            List<String> categories=read(room.categories());
            String placeholders=String.join(",",java.util.Collections.nCopies(categories.size(),"?"));
            boolean limited=room.questionLimit()>0;
            Object[] args=new Object[categories.size()+(limited?1:0)];for(int i=0;i<categories.size();i++)args[i]=categories.get(i);if(limited)args[categories.size()]=room.questionLimit();
            String difficultyOrder=room.mode().equals("TRYHARD")?"CASE WHEN lower(z.difficulty) LIKE '%dif%' THEN 0 WHEN lower(z.difficulty) LIKE '%med%' OR lower(z.difficulty) LIKE '%méd%' THEN 1 ELSE 2 END,":"";
            String limitClause=limited?" LIMIT ?":"";
            questions.addAll(jdbc.query("SELECT q.quiz_id,q.id question_id FROM questions q JOIN quizzes z ON z.id=q.quiz_id WHERE z.published=1 AND z.category IN ("+placeholders+") ORDER BY "+difficultyOrder+"RAND()"+limitClause,(rs,n)->new QuestionRef(rs.getString("quiz_id"),rs.getString("question_id")),args));
            if(questions.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Não existem questões publicadas nas matérias selecionadas");
        }
        int limit=requestedQuestionCount(room);
        if(("REEL".equals(room.mode())||"TRYHARD".equals(room.mode()))&&limit>0&&questions.size()>limit) questions=new ArrayList<>(questions.subList(0,limit));
        for(int i=0;i<questions.size();i++) { QuestionRef question=questions.get(i);jdbc.update("INSERT INTO group_room_questions(room_id,sequence_no,quiz_id,question_id) VALUES(?,?,?,?)",room.id(),i+1,question.quizId(),question.questionId()); }
        jdbc.update("UPDATE group_room_questions SET turn_started_at=? WHERE room_id=? AND sequence_no=1",Timestamp.from(Instant.now()),room.id());
        jdbc.update("UPDATE group_room_players SET response_time_ms=0 WHERE room_id=?",room.id());
        jdbc.update("UPDATE group_rooms SET status='PLAYING',question_number=1,total_questions=?,current_turn_order=0 WHERE id=?",questions.size(),room.id());
        return view(requireRoom(room.accessCode()),userId);
    }

    @PostMapping("/{code}/answer")
    @Transactional
    public RoomView answer(@PathVariable String code,@Valid @RequestBody AnswerRequest request,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        if(!"PLAYING".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida não está em andamento");
        List<String> current=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND order_index=?",String.class,room.id(),room.currentTurnOrder());
        if(current.isEmpty()||!current.get(0).equals(userId)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Aguarde seu turno para responder");
        List<String> questionIds=jdbc.queryForList("SELECT question_id FROM group_room_questions WHERE room_id=? AND sequence_no=? AND answer_status IS NULL",String.class,room.id(),room.questionNumber());
        if(questionIds.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT,"A pergunta atual já foi respondida");
        String questionId=questionIds.get(0);
        List<Timestamp> turnStarted=jdbc.query("SELECT turn_started_at FROM group_room_questions WHERE room_id=? AND sequence_no=?",(rs,n)->rs.getTimestamp(1),room.id(),room.questionNumber());
        long responseTimeMs=turnStarted.isEmpty()||turnStarted.get(0)==null?0:Math.max(0,Duration.between(turnStarted.get(0).toInstant(),Instant.now()).toMillis());
        List<Integer> selectedCorrect=request.selectedOptionId()==null?List.of():jdbc.queryForList("SELECT is_correct FROM options WHERE id=? AND question_id=?",Integer.class,request.selectedOptionId(),questionId);
        if(request.selectedOptionId()!=null&&selectedCorrect.isEmpty()) throw bad("A alternativa selecionada não pertence à pergunta atual");
        boolean correct=!selectedCorrect.isEmpty()&&selectedCorrect.get(0)!=0;
        Map<String,Object> player=jdbc.queryForList("SELECT guardian_active FROM group_room_players WHERE room_id=? AND user_id=?",room.id(),userId).get(0);
        boolean protectedError=!correct&&((Number)player.get("guardian_active")).intValue()!=0;
        String status=correct?"CORRECT":protectedError?"PROTECTED":"INCORRECT";
        int claimed=jdbc.update("UPDATE group_room_questions SET answered_by=?,answer_status=?,selected_option_id=?,answered_at=CURRENT_TIMESTAMP WHERE room_id=? AND sequence_no=? AND answer_status IS NULL",userId,status,"PROTECTED".equals(status)?null:request.selectedOptionId(),room.id(),room.questionNumber());
        if(claimed==0) throw new ResponseStatusException(HttpStatus.CONFLICT,"A pergunta atual já foi respondida");
        boolean doublePoints=correct&&jdbc.queryForObject("SELECT COUNT(*) FROM group_room_player_skills WHERE room_id=? AND user_id=? AND skill_code='DOUBLE' AND consumed=0",Integer.class,room.id(),userId)>0;
        int pointsAwarded=correct?Math.max(10,100-(int)Math.min(90,responseTimeMs/1000))*(doublePoints?2:1):0;
        if(correct) jdbc.update("UPDATE group_room_players SET score=score+?,correct_count=correct_count+1,response_time_ms=response_time_ms+? WHERE room_id=? AND user_id=?",pointsAwarded,responseTimeMs,room.id(),userId);
        else if(protectedError) jdbc.update("UPDATE group_room_players SET guardian_active=0,incorrect_count=incorrect_count+1,response_time_ms=response_time_ms+? WHERE room_id=? AND user_id=?",responseTimeMs,room.id(),userId);
        else jdbc.update("UPDATE group_room_players SET incorrect_count=incorrect_count+1,response_time_ms=response_time_ms+? WHERE room_id=? AND user_id=?",responseTimeMs,room.id(),userId);
        if(doublePoints) jdbc.update("UPDATE group_room_player_skills SET consumed=1 WHERE room_id=? AND user_id=? AND skill_code='DOUBLE'",room.id(),userId);
        int nextTurn=nextTurnOrder(room,userId);
        int nextQuestion=room.questionNumber()+1;
        String nextStatus=nextQuestion>room.totalQuestions()?"FINISHED":"PLAYING";
        jdbc.update("UPDATE group_rooms SET question_number=?,current_turn_order=?,status=? WHERE id=?",Math.min(nextQuestion,room.totalQuestions()),nextTurn,nextStatus,room.id());
        if("PLAYING".equals(nextStatus)) jdbc.update("UPDATE group_room_questions SET turn_started_at=? WHERE room_id=? AND sequence_no=?",Timestamp.from(Instant.now()),room.id(),nextQuestion);
        else saveMatchResults(room);
        return view(requireRoom(room.accessCode()),userId);
    }

    @PostMapping("/{code}/selection")
    @Transactional
    public RoomView selectAnswer(@PathVariable String code,@Valid @RequestBody SelectionRequest request,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        if(!"PLAYING".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida não está em andamento");
        List<String> current=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND order_index=?",String.class,room.id(),room.currentTurnOrder());
        if(current.isEmpty()||!current.get(0).equals(userId)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Somente quem está no turno pode escolher uma alternativa");
        List<String> questionIds=jdbc.queryForList("SELECT question_id FROM group_room_questions WHERE room_id=? AND sequence_no=? AND answer_status IS NULL",String.class,room.id(),room.questionNumber());
        if(questionIds.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT,"A questão atual já foi respondida");
        Integer optionExists=jdbc.queryForObject("SELECT COUNT(*) FROM options WHERE id=? AND question_id=?",Integer.class,request.selectedOptionId(),questionIds.get(0));
        if(optionExists==null||optionExists==0) throw bad("A alternativa selecionada não pertence à questão atual");
        jdbc.update("UPDATE group_room_questions SET selected_option_id=? WHERE room_id=? AND sequence_no=? AND answer_status IS NULL",request.selectedOptionId(),room.id(),room.questionNumber());
        return view(requireRoom(room.accessCode()),userId);
    }

    private void saveMatchResults(RoomRow room) {
        Integer matchNumber=jdbc.queryForObject("SELECT COALESCE(MAX(match_number),0)+1 FROM group_room_match_results WHERE room_id=?",Integer.class,room.id());
        String matchId=UUID.randomUUID().toString();
        List<MatchPlayerResult> players=jdbc.query("SELECT user_id,player_name,team_no,score,correct_count,incorrect_count,response_time_ms FROM group_room_players WHERE room_id=? ORDER BY order_index",
            (rs,n)->new MatchPlayerResult(rs.getString("user_id"),rs.getString("player_name"),rs.getInt("team_no"),rs.getInt("score"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getLong("response_time_ms")),room.id());
        for(MatchPlayerResult player:players) jdbc.update("INSERT INTO group_room_match_results(id,match_id,room_id,match_number,user_id,player_name,team_no,score,correct_count,incorrect_count,response_time_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?)",UUID.randomUUID().toString(),matchId,room.id(),matchNumber,player.userId(),player.playerName(),player.teamNo(),player.score(),player.correctAnswers(),player.incorrectAnswers(),player.responseTimeMs());
    }

    @PostMapping("/{code}/skills/guardian")
    @Transactional
    public RoomView activateGuardian(@PathVariable String code,Authentication authentication) {
        return executeSkill(code,"GUARDIAN",null,authentication);
    }

    @PostMapping("/{code}/skills")
    @Transactional
    public RoomView useSkill(@PathVariable String code,@RequestBody SkillRequest request,Authentication authentication) {
        return executeSkill(code,request==null?null:request.skillCode(),request==null?null:request.targetUserId(),authentication);
    }

    private RoomView executeSkill(String code,String skillCode,String target,Authentication authentication) {
        TokenService.Claims actor=claims(authentication);String userId=actor.id();boolean unlimitedSkills="ADMIN".equals(actor.role());RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        if(!"PLAYING".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"As habilidades só podem ser usadas durante a partida");
        List<String> current=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND order_index=?",String.class,room.id(),room.currentTurnOrder());
        if(current.isEmpty()||!current.get(0).equals(userId)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Use habilidades somente no seu turno");
        String[] allowed={"GUARDIAN","ORACLE","DOUBLE","RESET_TIMER","STEAL","ERASER","BONUS","TEAM_GUARD","SABOTAGE","PASS"};
        if(skillCode==null||java.util.Arrays.stream(allowed).noneMatch(skillCode::equals)) throw bad("Habilidade desconhecida");
        if(!unlimitedSkills&&jdbc.queryForObject("SELECT COUNT(*) FROM group_room_player_skills WHERE room_id=? AND user_id=? AND skill_code=?",Integer.class,room.id(),userId,skillCode)>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Você já usou esta habilidade nesta partida");
        if(unlimitedSkills) jdbc.update("DELETE FROM group_room_player_skills WHERE room_id=? AND user_id=? AND skill_code=?",room.id(),userId,skillCode);
        String playerName=playerName(room.id(),userId);String message;
        switch(skillCode) {
            case "GUARDIAN" -> { jdbc.update("UPDATE group_room_players SET guardian_used=1,guardian_active=1 WHERE room_id=? AND user_id=?",room.id(),userId);message="ativou Anjo da Guarda: o próximo erro será protegido."; }
            case "ORACLE" -> { jdbc.update("UPDATE group_room_questions SET selected_option_id=NULL WHERE room_id=? AND sequence_no=?",room.id(),room.questionNumber());message="usou Dica do Oráculo: duas alternativas incorretas foram eliminadas para todos."; }
            case "DOUBLE" -> message="ativou Dobro de Pontos para a próxima resposta correta.";
            case "RESET_TIMER" -> { jdbc.update("UPDATE group_room_questions SET turn_started_at=? WHERE room_id=? AND sequence_no=?",Timestamp.from(Instant.now()),room.id(),room.questionNumber());message="reiniciou o cronômetro da questão."; }
            case "STEAL" -> { requireSkillTarget(room,userId,target);int stolen=Math.min(50,jdbc.queryForObject("SELECT score FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),target));jdbc.update("UPDATE group_room_players SET score=score-? WHERE room_id=? AND user_id=?",stolen,room.id(),target);jdbc.update("UPDATE group_room_players SET score=score+? WHERE room_id=? AND user_id=?",stolen,room.id(),userId);message="roubou "+stolen+" pontos de "+playerName(room.id(),target)+"."; }
            case "ERASER" -> { int fixed=jdbc.update("UPDATE group_room_players SET incorrect_count=incorrect_count-1 WHERE room_id=? AND user_id=? AND incorrect_count>0",room.id(),userId);if(fixed==0)throw new ResponseStatusException(HttpStatus.CONFLICT,"Você não tem erros para apagar.");message="apagou um erro do seu placar."; }
            case "BONUS" -> { jdbc.update("UPDATE group_room_players SET score=score+35 WHERE room_id=? AND user_id=?",room.id(),userId);message="ganhou 35 pontos bônus."; }
            case "TEAM_GUARD" -> { int team=jdbc.queryForObject("SELECT team_no FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),userId);int protectedPlayers=jdbc.update("UPDATE group_room_players SET guardian_active=1 WHERE room_id=? AND team_no=? AND user_id<>?",room.id(),team,userId);if(protectedPlayers==0)throw new ResponseStatusException(HttpStatus.CONFLICT,"Não há companheiros de equipe para proteger.");message="ativou Escudo Coletivo para sua equipe."; }
            case "SABOTAGE" -> { requireSkillTarget(room,userId,target);jdbc.update("UPDATE group_room_players SET response_time_ms=response_time_ms+15000 WHERE room_id=? AND user_id=?",room.id(),target);message="adicionou 15 segundos ao tempo de resposta de "+playerName(room.id(),target)+"."; }
            case "PASS" -> { jdbc.update("UPDATE group_room_players SET incorrect_count=incorrect_count+1 WHERE room_id=? AND user_id=?",room.id(),userId);jdbc.update("UPDATE group_room_questions SET answered_by=?,answer_status='INCORRECT',answered_at=CURRENT_TIMESTAMP WHERE room_id=? AND sequence_no=?",userId,room.id(),room.questionNumber());int next=room.questionNumber()+1;String nextStatus=next>room.totalQuestions()?"FINISHED":"PLAYING";jdbc.update("UPDATE group_rooms SET question_number=?,current_turn_order=?,status=? WHERE id=?",Math.min(next,room.totalQuestions()),nextTurnOrder(room,userId),nextStatus,room.id());if("PLAYING".equals(nextStatus))jdbc.update("UPDATE group_room_questions SET turn_started_at=? WHERE room_id=? AND sequence_no=?",Timestamp.from(Instant.now()),room.id(),next);else saveMatchResults(room);message="passou a questão e recebeu um erro."; }
            default -> throw bad("Habilidade desconhecida");
        }
        jdbc.update("INSERT INTO group_room_player_skills(room_id,user_id,skill_code,question_number,consumed) VALUES(?,?,?,?,?)",room.id(),userId,skillCode,room.questionNumber(),"DOUBLE".equals(skillCode)?0:1);
        jdbc.update("INSERT INTO group_room_events(id,room_id,player_name,message,event_type) VALUES(?,?,?,?, 'SKILL')",UUID.randomUUID().toString(),room.id(),playerName,playerName+" "+message);
        return view(requireRoom(room.accessCode()),userId);
    }

    private void requireSkillTarget(RoomRow room,String userId,String target) { if(target==null||target.isBlank()||target.equals(userId)||jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),target).isEmpty())throw bad("Selecione outro jogador da sala."); }
    private String playerName(String roomId,String userId) { return jdbc.queryForList("SELECT player_name FROM group_room_players WHERE room_id=? AND user_id=?",String.class,roomId,userId).stream().findFirst().orElse("jogador"); }

    @PostMapping("/{code}/switch-requests")
    @Transactional
    public RoomView requestSwitch(@PathVariable String code,@Valid @RequestBody SwitchRequestInput request,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);requireMember(room.id(),request.targetUserId());
        if("FINISHED".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida já terminou");
        if(userId.equals(request.targetUserId())) throw bad("Escolha outro jogador para a troca");
        int used=jdbc.queryForObject("SELECT seat_switch_used FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),userId);
        if(used!=0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Você já usou seu único pedido de troca de lugar");
        List<String> existing=jdbc.queryForList("SELECT id FROM group_room_switch_requests WHERE room_id=? AND requester_user_id=?",String.class,room.id(),userId);
        if(!existing.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT,"Seu pedido único de troca já foi enviado");
        String requestId=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO group_room_switch_requests(id,room_id,requester_user_id,target_user_id) VALUES(?,?,?,?)",requestId,room.id(),userId,request.targetUserId());
        jdbc.update("UPDATE group_room_players SET seat_switch_used=1 WHERE room_id=? AND user_id=?",room.id(),userId);
        return view(requireRoom(room.accessCode()),userId);
    }

    @PostMapping("/{code}/switch-requests/{requestId}")
    @Transactional
    public RoomView decideSwitch(@PathVariable String code,@PathVariable String requestId,@Valid @RequestBody SwitchDecision decision,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        if("FINISHED".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida já terminou");
        List<Map<String,Object>> rows=jdbc.queryForList("SELECT requester_user_id,target_user_id,status FROM group_room_switch_requests WHERE id=? AND room_id=?",requestId,room.id());
        if(rows.isEmpty()||!userId.equals(rows.get(0).get("target_user_id"))||!"PENDING".equals(rows.get(0).get("status"))) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Pedido de troca não encontrado");
        String requester=String.valueOf(rows.get(0).get("requester_user_id"));
        if(Boolean.TRUE.equals(decision.accept())) {
            List<Integer> indices=jdbc.queryForList("SELECT order_index FROM group_room_players WHERE room_id=? AND user_id IN (?,?) ORDER BY CASE user_id WHEN ? THEN 0 ELSE 1 END",Integer.class,room.id(),requester,userId,requester);
            if(indices.size()!=2) throw new ResponseStatusException(HttpStatus.CONFLICT,"Um dos jogadores não está mais nesta sala");
            String activeTurnUser=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND order_index=?",String.class,room.id(),room.currentTurnOrder()).stream().findFirst().orElse("");
            jdbc.update("UPDATE group_room_players SET order_index=-1 WHERE room_id=? AND user_id=?",room.id(),requester);
            jdbc.update("UPDATE group_room_players SET order_index=? WHERE room_id=? AND user_id=?",indices.get(0),room.id(),userId);
            jdbc.update("UPDATE group_room_players SET order_index=? WHERE room_id=? AND user_id=?",indices.get(1),room.id(),requester);
            if(!activeTurnUser.isBlank()) { List<Integer> activeOrder=jdbc.queryForList("SELECT order_index FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),activeTurnUser);if(!activeOrder.isEmpty())jdbc.update("UPDATE group_rooms SET current_turn_order=? WHERE id=?",activeOrder.get(0),room.id()); }
        }
        jdbc.update("UPDATE group_room_switch_requests SET status=? WHERE id=?",Boolean.TRUE.equals(decision.accept())?"ACCEPTED":"DECLINED",requestId);
        return view(requireRoom(room.accessCode()),userId);
    }

    private int requestedQuestionCount(RoomRow room) {
        return room.questionLimit();
    }

    private QuestionMaterial question(String questionId) {
        List<Map<String,Object>> questionRows=jdbc.queryForList("SELECT z.title,z.category,q.text,q.explanation FROM questions q JOIN quizzes z ON z.id=q.quiz_id WHERE q.id=?",questionId);
        if(questionRows.isEmpty()) return null;Map<String,Object> row=questionRows.get(0);
        List<Option> options=jdbc.query("SELECT id,text FROM options WHERE question_id=? ORDER BY order_index",(rs,n)->new Option(rs.getString("id"),rs.getString("text")),questionId);
        String correct=jdbc.queryForObject("SELECT text FROM options WHERE question_id=? AND is_correct=1 LIMIT 1",String.class,questionId);
        return new QuestionMaterial(String.valueOf(row.get("title")),String.valueOf(row.get("category")),String.valueOf(row.get("text")),String.valueOf(row.get("explanation")),correct,options);
    }

    private RoomView view(RoomRow room,String viewerId) {
        jdbc.update("UPDATE group_room_players SET last_active_at=? WHERE room_id=? AND user_id=?",activeTimestamp(),room.id(),viewerId);
        List<Player> players=jdbc.query("SELECT p.user_id,p.player_name,p.avatar_data_url,p.order_index,p.score,p.correct_count,p.incorrect_count,p.guardian_used,p.guardian_active,p.seat_switch_used,p.team_no,p.response_time_ms,(SELECT COUNT(*) FROM group_room_kick_votes v WHERE v.room_id=p.room_id AND v.target_user_id=p.user_id) kick_votes,EXISTS(SELECT 1 FROM group_room_kick_votes v WHERE v.room_id=p.room_id AND v.target_user_id=p.user_id AND v.voter_user_id=?) has_voted FROM group_room_players p WHERE p.room_id=? ORDER BY p.order_index",
            (rs,n)->new Player(rs.getString("user_id"),rs.getString("player_name"),rs.getString("avatar_data_url"),rs.getInt("order_index"),rs.getInt("score"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("guardian_used")!=0,rs.getInt("guardian_active")!=0,rs.getInt("seat_switch_used")!=0,rs.getInt("order_index")==room.currentTurnOrder(),rs.getInt("team_no"),rs.getInt("kick_votes"),rs.getInt("has_voted")!=0,rs.getLong("response_time_ms")),viewerId,room.id());
        List<TeamScore> teamScores=jdbc.query("SELECT team_no,SUM(score) score,SUM(correct_count) correct_count,SUM(incorrect_count) incorrect_count,COUNT(*) players,SUM(response_time_ms) response_time_ms FROM group_room_players WHERE room_id=? GROUP BY team_no ORDER BY team_no",
            (rs,n)->new TeamScore(rs.getInt("team_no"),rs.getInt("score"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("players"),rs.getLong("response_time_ms")),room.id());
        String currentUser=players.stream().filter(Player::isCurrentTurn).map(Player::userId).findFirst().orElse(null);
        Question currentQuestion=null;long turnStartedAtMs=0;List<String> hiddenOptionIds=List.of();
        if("PLAYING".equals(room.status())) {
            List<String> ids=jdbc.queryForList("SELECT question_id FROM group_room_questions WHERE room_id=? AND sequence_no=? AND answer_status IS NULL",String.class,room.id(),room.questionNumber());
            if(!ids.isEmpty()) { QuestionMaterial material=question(ids.get(0));if(material!=null) { List<Timestamp> starts=jdbc.query("SELECT turn_started_at FROM group_room_questions WHERE room_id=? AND sequence_no=?",(rs,n)->rs.getTimestamp(1),room.id(),room.questionNumber());if(!starts.isEmpty()&&starts.get(0)!=null)turnStartedAtMs=starts.get(0).getTime();String selectedOption=jdbc.queryForList("SELECT selected_option_id FROM group_room_questions WHERE room_id=? AND sequence_no=?",String.class,room.id(),room.questionNumber()).stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);List<Option> shown=material.options();if(jdbc.queryForObject("SELECT COUNT(*) FROM group_room_player_skills WHERE room_id=? AND skill_code='ORACLE' AND question_number=?",Integer.class,room.id(),room.questionNumber())>0) { List<String> eliminated=jdbc.queryForList("SELECT id FROM options WHERE question_id=? AND is_correct=0 ORDER BY order_index LIMIT 2",String.class,ids.get(0));hiddenOptionIds=eliminated;shown=shown.stream().filter(option->!eliminated.contains(option.id())).toList(); }currentQuestion=new Question(material.quizTitle(),material.category(),material.text(),shown,selectedOption); } }
        }
        Feedback feedback=null;
        List<Map<String,Object>> last=jdbc.queryForList("SELECT p.name player_name,r.answer_status,o.text correct_answer,q.explanation FROM group_room_questions r JOIN users p ON p.id=r.answered_by JOIN questions q ON q.id=r.question_id JOIN options o ON o.question_id=q.id AND o.is_correct=1 WHERE r.room_id=? AND r.answer_status IS NOT NULL ORDER BY r.sequence_no DESC LIMIT 1",room.id());
        if(!last.isEmpty()) {Map<String,Object> row=last.get(0);feedback=new Feedback(String.valueOf(row.get("player_name")),String.valueOf(row.get("answer_status")),String.valueOf(row.get("correct_answer")),String.valueOf(row.get("explanation")));}
        List<SwitchRequestView> requests=jdbc.query("SELECT r.id,r.requester_user_id,a.name requester_name,r.target_user_id,b.name target_name,r.status FROM group_room_switch_requests r JOIN users a ON a.id=r.requester_user_id JOIN users b ON b.id=r.target_user_id WHERE r.room_id=? AND r.status='PENDING' ORDER BY r.created_at",
            (rs,n)->new SwitchRequestView(rs.getString("id"),rs.getString("requester_user_id"),rs.getString("requester_name"),rs.getString("target_user_id"),rs.getString("target_name"),rs.getString("status")),room.id());
        List<RoomEvent> events=jdbc.query("SELECT id,player_name,message,created_at,event_type FROM group_room_events WHERE room_id=? ORDER BY created_at DESC,id DESC LIMIT 100",
            (rs,n)->new RoomEvent(rs.getString("id"),rs.getString("player_name"),rs.getString("message"),rs.getString("created_at"),rs.getString("event_type")),room.id());
        Integer viewerTeam=players.stream().filter(player->player.userId().equals(viewerId)).map(player->Integer.valueOf(player.teamNo())).findFirst().orElse(null);
        List<ChatMessage> messages;
        if(viewerTeam==null) messages=jdbc.query("SELECT id,author_id,author_name,content,created_at,team_no FROM (SELECT id,author_id,author_name,content,created_at,team_no FROM group_room_messages WHERE room_id=? ORDER BY created_at DESC,id DESC LIMIT 120) recent ORDER BY created_at,id",
            (rs,n)->new ChatMessage(rs.getString("id"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("content"),rs.getString("created_at"),(Integer)rs.getObject("team_no")),room.id());
        else if(!"TEAMS".equals(room.competitionType())) messages=jdbc.query("SELECT id,author_id,author_name,content,created_at,team_no FROM (SELECT id,author_id,author_name,content,created_at,team_no FROM group_room_messages WHERE room_id=? AND (team_no IS NULL OR team_no=?) ORDER BY created_at DESC,id DESC LIMIT 120) recent ORDER BY created_at,id",
            (rs,n)->new ChatMessage(rs.getString("id"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("content"),rs.getString("created_at"),(Integer)rs.getObject("team_no")),room.id(),viewerTeam);
        else messages=jdbc.query("SELECT id,author_id,author_name,content,created_at,team_no FROM (SELECT id,author_id,author_name,content,created_at,team_no FROM group_room_messages WHERE room_id=? AND team_no=? ORDER BY created_at DESC,id DESC LIMIT 120) recent ORDER BY created_at,id",
            (rs,n)->new ChatMessage(rs.getString("id"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("content"),rs.getString("created_at"),(Integer)rs.getObject("team_no")),room.id(),viewerTeam);
        List<String> usedSkills=jdbc.queryForList("SELECT skill_code FROM group_room_player_skills WHERE room_id=? AND user_id=?",String.class,room.id(),viewerId);
        return new RoomView(room.id(),room.accessCode(),room.name(),room.mode(),room.competitionType(),room.minimumPlayers(),read(room.quizIds()),read(room.categories()),room.questionLimit(),room.status(),room.hostUserId(),room.questionNumber(),room.totalQuestions(),currentUser,turnStartedAtMs,currentQuestion,feedback,players,teamScores,requests,events,messages,usedSkills,hiddenOptionIds);
    }

    private RoomRow requireRoom(String code) {
        List<RoomRow> rows=jdbc.query("SELECT id,access_code,name,host_user_id,mode,quiz_ids,categories,question_limit,status,question_number,total_questions,current_turn_order,competition_type,minimum_players FROM group_rooms WHERE access_code=?",(rs,n)->new RoomRow(rs.getString("id"),rs.getString("access_code"),rs.getString("name"),rs.getString("host_user_id"),rs.getString("mode"),rs.getString("quiz_ids"),rs.getString("categories"),rs.getInt("question_limit"),rs.getString("status"),rs.getInt("question_number"),rs.getInt("total_questions"),rs.getInt("current_turn_order"),rs.getString("competition_type"),rs.getInt("minimum_players")),code.trim().toUpperCase());
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Sala não encontrada. Confira o código de convite.");return rows.get(0);
    }
    private void requireMember(String roomId,String userId) { if(jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND user_id=?",String.class,roomId,userId).isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Você não participa desta sala"); }
    private void requireAdmin(TokenService.Claims actor) { if(!"ADMIN".equals(actor.role())) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente um administrador pode moderar a sala"); }
    private void requireRoomAccess(RoomRow room,TokenService.Claims actor) { if(!"ADMIN".equals(actor.role())) requireMember(room.id(),actor.id()); }
    private int nextTurnOrder(RoomRow room,String answeredUserId) {
        List<Integer> currentTeam=jdbc.queryForList("SELECT team_no FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),answeredUserId);
        if(("DUEL".equals(room.competitionType())||"TEAMS".equals(room.competitionType()))&&!currentTeam.isEmpty()) {
            List<Integer> opponent=jdbc.queryForList("SELECT order_index FROM group_room_players WHERE room_id=? AND team_no<>? ORDER BY CASE WHEN order_index>? THEN 0 ELSE 1 END,order_index LIMIT 1",Integer.class,room.id(),currentTeam.get(0),room.currentTurnOrder());
            if(!opponent.isEmpty()) return opponent.get(0);
        }
        List<Integer> next=jdbc.queryForList("SELECT order_index FROM group_room_players WHERE room_id=? ORDER BY CASE WHEN order_index>? THEN 0 ELSE 1 END,order_index LIMIT 1",Integer.class,room.id(),room.currentTurnOrder());
        return next.get(0);
    }
    private void requireHost(RoomRow room,String userId) { if(!room.hostUserId().equals(userId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente quem criou a sala pode iniciar a partida"); }
    private Map<String,Object> account(String userId) { List<Map<String,Object>> rows=jdbc.queryForList("SELECT name,avatar_data_url FROM users WHERE id=?",userId);if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);return rows.get(0); }
    private TokenService.Claims claims(Authentication auth) { if(auth==null||!(auth.getPrincipal() instanceof TokenService.Claims claims))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Entre para participar de uma sala");return claims; }
    private List<String> clean(List<String> values) { if(values==null)return List.of();return values.stream().filter(value->value!=null&&!value.isBlank()).map(String::trim).distinct().toList(); }
    private String write(List<String> values) { try{return json.writeValueAsString(values);}catch(Exception ex){throw new IllegalStateException(ex);} }
    private List<String> read(String value) { try{return json.readValue(value,STRING_LIST);}catch(Exception ex){throw new IllegalStateException("Configuração inválida da sala",ex);} }
    private void validateQuestionLimit(String mode,Integer questionCount) {
        if(questionCount==null) return;
        if(questionCount==0 && !"TRYHARD".equals(mode)) throw bad("O modo infinito está disponível apenas no Reel TryHard");
        if(questionCount!=0 && questionCount<5) throw bad("O número de turnos deve ser infinito ou entre 5 e 30");
    }

    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
