package com.quizly.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/groups/rooms")
public class GroupLearningController {
    public record CreateRequest(@NotBlank @Size(min=2,max=80) String name,
                                @Pattern(regexp="QUIZ|TRAIL|REEL|TRYHARD") String mode,
                                @Size(max=10) List<@NotBlank @Size(max=80) String> quizIds,
                                @Size(max=10) List<@NotBlank @Size(max=60) String> categories,
                                @jakarta.validation.constraints.Min(5) @jakarta.validation.constraints.Max(30) Integer questionCount) {}
    public record JoinRequest(@NotBlank @Size(max=16) String code) {}
    public record AnswerRequest(@NotBlank String selectedOptionId) {}
    public record SwitchRequestInput(@NotBlank String targetUserId) {}
    public record SwitchDecision(@jakarta.validation.constraints.NotNull Boolean accept) {}
    public record Player(String userId,String name,String avatarDataUrl,int order,int score,int correctAnswers,int incorrectAnswers,
                         boolean guardianUsed,boolean seatSwitchUsed,boolean isCurrentTurn) {}
    public record Option(String id,String text) {}
    public record Question(String quizTitle,String category,String text,List<Option> options) {}
    public record Feedback(String playerName,String status,String correctAnswer,String explanation) {}
    public record SwitchRequestView(String id,String requesterUserId,String requesterName,String targetUserId,String targetName,String status) {}
    public record RoomView(String id,String code,String name,String mode,String status,String hostUserId,int questionNumber,
                           int totalQuestions,String currentTurnUserId,Question currentQuestion,Feedback lastFeedback,
                           List<Player> players,List<SwitchRequestView> switchRequests) {}
    private record RoomRow(String id,String accessCode,String name,String hostUserId,String mode,String quizIds,String categories,
                           int questionLimit,String status,int questionNumber,int totalQuestions,int currentTurnOrder) {}
    private record QuestionRef(String quizId,String questionId) {}
    private record QuestionMaterial(String quizTitle,String category,String text,String explanation,String correctAnswer,List<Option> options) {}
    private static final TypeReference<List<String>> STRING_LIST=new TypeReference<>(){};

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    public GroupLearningController(JdbcTemplate jdbc,ObjectMapper json) { this.jdbc=jdbc;this.json=json; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public RoomView create(@Valid @RequestBody CreateRequest request,Authentication authentication) {
        String userId=claims(authentication).id();
        String mode=request.mode()==null?"QUIZ":request.mode();
        List<String> quizIds=clean(request.quizIds()),categories=clean(request.categories());
        if("QUIZ".equals(mode)&&(quizIds.size()!=1||!categories.isEmpty())) throw bad("Selecione um quiz para a sala");
        if("TRAIL".equals(mode)&&(quizIds.size()<2||!categories.isEmpty())) throw bad("Selecione de 2 a 10 quizzes para a trilha");
        if(("REEL".equals(mode)||"TRYHARD".equals(mode))&&(categories.isEmpty()||!quizIds.isEmpty())) throw bad("Selecione ao menos uma matéria para a partida");
        String id=UUID.randomUUID().toString();
        String code;
        do { code=UUID.randomUUID().toString().replace("-","").substring(0,8).toUpperCase(); }
        while(!jdbc.queryForList("SELECT access_code FROM group_rooms WHERE access_code=?",String.class,code).isEmpty());
        Map<String,Object> account=account(userId);
        int questionLimit=request.questionCount()==null?10:request.questionCount();
        jdbc.update("INSERT INTO group_rooms(id,access_code,name,host_user_id,mode,quiz_ids,categories,question_limit) VALUES(?,?,?,?,?,?,?,?)",
            id,code,request.name().trim(),userId,mode,write(quizIds),write(categories),questionLimit);
        jdbc.update("INSERT INTO group_room_players(room_id,user_id,player_name,avatar_data_url,order_index) VALUES(?,?,?,?,0)",id,userId,account.get("name"),account.get("avatar_data_url"));
        return view(requireRoom(code),userId);
    }

    @PostMapping("/join")
    @Transactional
    public RoomView join(@Valid @RequestBody JoinRequest request,Authentication authentication) {
        String userId=claims(authentication).id(); RoomRow room=requireRoom(request.code());
        if(!"LOBBY".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A partida já começou e não aceita novos jogadores");
        if(!jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND user_id=?",String.class,room.id(),userId).isEmpty()) return view(room,userId);
        int players=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=?",Integer.class,room.id());
        if(players>=12) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta sala já atingiu o limite de 12 jogadores");
        Map<String,Object> account=account(userId);
        jdbc.update("INSERT INTO group_room_players(room_id,user_id,player_name,avatar_data_url,order_index) VALUES(?,?,?,?,?)",room.id(),userId,account.get("name"),account.get("avatar_data_url"),players);
        return view(requireRoom(room.accessCode()),userId);
    }

    @GetMapping("/{code}")
    public RoomView get(@PathVariable String code,Authentication authentication) { String userId=claims(authentication).id();return view(requireRoom(code),userId); }

    @DeleteMapping("/{code}/leave")
    @Transactional
    public Map<String,Boolean> leave(@PathVariable String code,Authentication authentication) {
        String userId=claims(authentication).id();RoomRow room=requireRoom(code);requireMember(room.id(),userId);
        List<String> ordered=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? ORDER BY order_index",String.class,room.id());
        List<String> remaining=ordered.stream().filter(id->!id.equals(userId)).toList();
        if(remaining.isEmpty()) { jdbc.update("DELETE FROM group_rooms WHERE id=?",room.id());return Map.of("left",true); }
        String activeTurnUser="";
        if("PLAYING".equals(room.status())) {
            activeTurnUser=jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND order_index=?",String.class,room.id(),room.currentTurnOrder()).stream().findFirst().orElse("");
            if(activeTurnUser.equals(userId)) {
                int leavingIndex=ordered.indexOf(userId);
                activeTurnUser=ordered.get((leavingIndex+1)%ordered.size());
            }
        }
        jdbc.update("DELETE FROM group_room_switch_requests WHERE room_id=? AND (requester_user_id=? OR target_user_id=?)",room.id(),userId,userId);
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
        return Map.of("left",true);
    }

    @PostMapping("/{code}/start")
    @Transactional
    public RoomView start(@PathVariable String code,Authentication authentication) {
        String userId=claims(authentication).id(); RoomRow room=requireRoom(code); requireMember(room.id(),userId); requireHost(room,userId);
        if(!"LOBBY".equals(room.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta sala já foi iniciada");
        int members=jdbc.queryForObject("SELECT COUNT(*) FROM group_room_players WHERE room_id=?",Integer.class,room.id());
        if(members<2) throw bad("Convide pelo menos outro jogador antes de iniciar");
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
            Object[] args=new Object[categories.size()+1];for(int i=0;i<categories.size();i++)args[i]=categories.get(i);args[categories.size()]=room.questionLimit();
            String difficultyOrder=room.mode().equals("TRYHARD")?"CASE WHEN lower(z.difficulty) LIKE '%dif%' THEN 0 WHEN lower(z.difficulty) LIKE '%med%' OR lower(z.difficulty) LIKE '%méd%' THEN 1 ELSE 2 END,":"";
            questions.addAll(jdbc.query("SELECT q.quiz_id,q.id question_id FROM questions q JOIN quizzes z ON z.id=q.quiz_id WHERE z.published=1 AND z.category IN ("+placeholders+") ORDER BY "+difficultyOrder+"RANDOM() LIMIT ?",(rs,n)->new QuestionRef(rs.getString("quiz_id"),rs.getString("question_id")),args));
            if(questions.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Não existem questões publicadas nas matérias selecionadas");
        }
        int limit=requestedQuestionCount(room);
        if(("REEL".equals(room.mode())||"TRYHARD".equals(room.mode()))&&questions.size()>limit) questions=new ArrayList<>(questions.subList(0,limit));
        for(int i=0;i<questions.size();i++) { QuestionRef question=questions.get(i);jdbc.update("INSERT INTO group_room_questions(room_id,sequence_no,quiz_id,question_id) VALUES(?,?,?,?)",room.id(),i+1,question.quizId(),question.questionId()); }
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
        List<Integer> selectedCorrect=request.selectedOptionId()==null?List.of():jdbc.queryForList("SELECT is_correct FROM options WHERE id=? AND question_id=?",Integer.class,request.selectedOptionId(),questionId);
        if(request.selectedOptionId()!=null&&selectedCorrect.isEmpty()) throw bad("A alternativa selecionada não pertence à pergunta atual");
        boolean correct=!selectedCorrect.isEmpty()&&selectedCorrect.get(0)!=0;
        int guardianUsed=jdbc.queryForObject("SELECT guardian_used FROM group_room_players WHERE room_id=? AND user_id=?",Integer.class,room.id(),userId);
        boolean protectedError=!correct&&guardianUsed==0;
        String status=correct?"CORRECT":protectedError?"PROTECTED":"INCORRECT";
        if(correct) jdbc.update("UPDATE group_room_players SET score=score+1,correct_count=correct_count+1 WHERE room_id=? AND user_id=?",room.id(),userId);
        else if(protectedError) jdbc.update("UPDATE group_room_players SET guardian_used=1 WHERE room_id=? AND user_id=?",room.id(),userId);
        else jdbc.update("UPDATE group_room_players SET incorrect_count=incorrect_count+1 WHERE room_id=? AND user_id=?",room.id(),userId);
        jdbc.update("UPDATE group_room_questions SET answered_by=?,answer_status=?,selected_option_id=?,answered_at=CURRENT_TIMESTAMP WHERE room_id=? AND sequence_no=?",userId,status,"PROTECTED".equals(status)?null:request.selectedOptionId(),room.id(),room.questionNumber());
        List<Integer> order=jdbc.queryForList("SELECT order_index FROM group_room_players WHERE room_id=? ORDER BY order_index",Integer.class,room.id());
        int currentIndex=order.indexOf(room.currentTurnOrder()),nextTurn=order.get((currentIndex+1)%order.size());
        int nextQuestion=room.questionNumber()+1;
        String nextStatus=nextQuestion>room.totalQuestions()?"FINISHED":"PLAYING";
        jdbc.update("UPDATE group_rooms SET question_number=?,current_turn_order=?,status=? WHERE id=?",Math.min(nextQuestion,room.totalQuestions()),nextTurn,nextStatus,room.id());
        return view(requireRoom(room.accessCode()),userId);
    }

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
        requireMember(room.id(),viewerId);
        List<Player> players=jdbc.query("SELECT user_id,player_name,avatar_data_url,order_index,score,correct_count,incorrect_count,guardian_used,seat_switch_used FROM group_room_players WHERE room_id=? ORDER BY order_index",
            (rs,n)->new Player(rs.getString("user_id"),rs.getString("player_name"),rs.getString("avatar_data_url"),rs.getInt("order_index"),rs.getInt("score"),rs.getInt("correct_count"),rs.getInt("incorrect_count"),rs.getInt("guardian_used")!=0,rs.getInt("seat_switch_used")!=0,rs.getInt("order_index")==room.currentTurnOrder()),room.id());
        String currentUser=players.stream().filter(Player::isCurrentTurn).map(Player::userId).findFirst().orElse(null);
        Question currentQuestion=null;
        if("PLAYING".equals(room.status())) {
            List<String> ids=jdbc.queryForList("SELECT question_id FROM group_room_questions WHERE room_id=? AND sequence_no=? AND answer_status IS NULL",String.class,room.id(),room.questionNumber());
            if(!ids.isEmpty()) { QuestionMaterial material=question(ids.get(0));if(material!=null)currentQuestion=new Question(material.quizTitle(),material.category(),material.text(),material.options()); }
        }
        Feedback feedback=null;
        List<Map<String,Object>> last=jdbc.queryForList("SELECT p.name player_name,r.answer_status,o.text correct_answer,q.explanation FROM group_room_questions r JOIN users p ON p.id=r.answered_by JOIN questions q ON q.id=r.question_id JOIN options o ON o.question_id=q.id AND o.is_correct=1 WHERE r.room_id=? AND r.answer_status IS NOT NULL ORDER BY r.sequence_no DESC LIMIT 1",room.id());
        if(!last.isEmpty()) {Map<String,Object> row=last.get(0);feedback=new Feedback(String.valueOf(row.get("player_name")),String.valueOf(row.get("answer_status")),String.valueOf(row.get("correct_answer")),String.valueOf(row.get("explanation")));}
        List<SwitchRequestView> requests=jdbc.query("SELECT r.id,r.requester_user_id,a.name requester_name,r.target_user_id,b.name target_name,r.status FROM group_room_switch_requests r JOIN users a ON a.id=r.requester_user_id JOIN users b ON b.id=r.target_user_id WHERE r.room_id=? AND r.status='PENDING' ORDER BY r.created_at",
            (rs,n)->new SwitchRequestView(rs.getString("id"),rs.getString("requester_user_id"),rs.getString("requester_name"),rs.getString("target_user_id"),rs.getString("target_name"),rs.getString("status")),room.id());
        return new RoomView(room.id(),room.accessCode(),room.name(),room.mode(),room.status(),room.hostUserId(),room.questionNumber(),room.totalQuestions(),currentUser,currentQuestion,feedback,players,requests);
    }

    private RoomRow requireRoom(String code) {
        List<RoomRow> rows=jdbc.query("SELECT id,access_code,name,host_user_id,mode,quiz_ids,categories,question_limit,status,question_number,total_questions,current_turn_order FROM group_rooms WHERE access_code=?",(rs,n)->new RoomRow(rs.getString("id"),rs.getString("access_code"),rs.getString("name"),rs.getString("host_user_id"),rs.getString("mode"),rs.getString("quiz_ids"),rs.getString("categories"),rs.getInt("question_limit"),rs.getString("status"),rs.getInt("question_number"),rs.getInt("total_questions"),rs.getInt("current_turn_order")),code.trim().toUpperCase());
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Sala não encontrada. Confira o código de convite.");return rows.get(0);
    }
    private void requireMember(String roomId,String userId) { if(jdbc.queryForList("SELECT user_id FROM group_room_players WHERE room_id=? AND user_id=?",String.class,roomId,userId).isEmpty()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Você não participa desta sala"); }
    private void requireHost(RoomRow room,String userId) { if(!room.hostUserId().equals(userId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente quem criou a sala pode iniciar a partida"); }
    private Map<String,Object> account(String userId) { List<Map<String,Object>> rows=jdbc.queryForList("SELECT name,avatar_data_url FROM users WHERE id=?",userId);if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);return rows.get(0); }
    private TokenService.Claims claims(Authentication auth) { if(auth==null||!(auth.getPrincipal() instanceof TokenService.Claims claims))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Entre para participar de uma sala");return claims; }
    private List<String> clean(List<String> values) { if(values==null)return List.of();return values.stream().filter(value->value!=null&&!value.isBlank()).map(String::trim).distinct().toList(); }
    private String write(List<String> values) { try{return json.writeValueAsString(values);}catch(Exception ex){throw new IllegalStateException(ex);} }
    private List<String> read(String value) { try{return json.readValue(value,STRING_LIST);}catch(Exception ex){throw new IllegalStateException("Configuração inválida da sala",ex);} }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
