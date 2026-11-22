package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.ReelService;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/reels/sessions")
    @Tag(name = "Modo Reel", description = "Sessões Reel, adaptativas, sobrevivência e Boss Quiz com persistência por resposta.")
@SecurityRequirement(name = "BearerAuth")
public class ReelController {
    public record StartRequest(@NotEmpty @Size(min=1,max=100) List<@NotBlank @Size(max=60) String> categories,@Pattern(regexp="REEL|TRYHARD|SURVIVAL|BOSS20") String mode) {}
    public record AnswerRequest(@NotBlank String questionId,String selectedOptionId,@NotNull @Min(0) @Max(180) Integer timeTaken) {}

    private final ReelService reels;
    private final AuditRepository audit;

    public ReelController(ReelService reels,AuditRepository audit) {
        this.reels=reels;
        this.audit=audit;
    }

    @PostMapping
    @Operation(summary = "Iniciar uma sessão de jogo", description = "Inicia Reel, TryHard Reel, Sobrevivência ou Boss Quiz. Sobrevivência concede três vidas; Boss Quiz apresenta vinte questões difíceis e exige dezesseis acertos.")
    @ResponseStatus(HttpStatus.CREATED)
    public ReelService.SessionView start(@Valid @RequestBody StartRequest request,Authentication authentication) {
        var user=claims(authentication);
        String mode=request.mode()==null?"REEL":request.mode();
        var session=reels.start(user.id(),request.categories(),mode);
        audit.record(user.id(),user.role(),"REEL_SESSION_STARTED","REEL_SESSION",session.id(),"mode="+mode+";categories="+String.join(",",session.categories()));
        return session;
    }

    @PostMapping("/{sessionId}/next")
    @Operation(summary = "Carregar a próxima pergunta")
    public ReelService.NextResult next(@PathVariable String sessionId,Authentication authentication) {
        return reels.next(sessionId,claims(authentication).id());
    }

    @PostMapping("/{sessionId}/answers")
    @Operation(summary = "Responder à pergunta atual", description = "A API corrige a alternativa, registra combo/XP e atualiza o agregado da sessão.")
    public ReelService.AnswerResult answer(@PathVariable String sessionId,@Valid @RequestBody AnswerRequest request,Authentication authentication) {
        var user=claims(authentication);
        var result=reels.answer(sessionId,user.id(),request.questionId(),request.selectedOptionId(),request.timeTaken());
        audit.record(user.id(),user.role(),result.correct()?"REEL_ANSWER_CORRECT":"REEL_ANSWER_INCORRECT","QUESTION",request.questionId(),
            "reelSessionId="+sessionId+";questionId="+request.questionId()+";xp="+result.experienceGained()+";combo="+result.session().currentCombo());
        if("FINISHED".equals(result.session().status())) audit.record(user.id(),user.role(),"REEL_SESSION_FINISHED","REEL_SESSION",sessionId,"mode="+result.session().mode()+";outcome="+result.session().gameOutcome()+";questions="+result.session().totalQuestions()+";correct="+result.session().correctCount()+";incorrect="+result.session().incorrectCount()+";xp="+result.session().totalExperience());
        return result;
    }

    @PostMapping("/{sessionId}/finish")
    @Operation(summary = "Encerrar sessão e obter o resumo")
    public ReelService.SessionView finish(@PathVariable String sessionId,Authentication authentication) {
        var user=claims(authentication);
        var session=reels.finish(sessionId,user.id());
        audit.record(user.id(),user.role(),"REEL_SESSION_FINISHED","REEL_SESSION",session.id(),"questions="+session.totalQuestions()+";correct="+session.correctCount()+";incorrect="+session.incorrectCount()+";xp="+session.totalExperience()+";bestCombo="+session.bestCombo());
        return session;
    }

    private TokenService.Claims claims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Entre para salvar sua sessão e ganhar XP");
        return claims;
    }
}
