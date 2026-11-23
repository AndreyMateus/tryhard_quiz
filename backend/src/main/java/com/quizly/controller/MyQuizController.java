package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.repository.QuizRepository;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/my/quizzes")
@Tag(name = "Meus quizzes", description = "Criação e manutenção dos quizzes do usuário autenticado.")
@SecurityRequirement(name = "BearerAuth")
public class MyQuizController {
    private final QuizRepository quizzes;
    private final AuditRepository audit;
    public MyQuizController(QuizRepository quizzes,AuditRepository audit) { this.quizzes=quizzes; this.audit=audit; }

    @GetMapping @Operation(summary = "Listar meus quizzes")
    public List<QuizRepository.QuizCard> list(Authentication auth) { return quizzes.listMineForStudio(userId(auth)); }
    @GetMapping("/{id}") @Operation(summary = "Consultar um quiz próprio")
    public QuizRepository.QuizData get(@PathVariable String id,Authentication auth) {
        var quiz=quizzes.findOwned(id,userId(auth));
        if(quiz==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado");
        return quiz;
    }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) @Operation(summary = "Criar um quiz próprio")
    public Map<String,String> create(@Valid @RequestBody QuizRepository.QuizInput input,Authentication auth) {
        try { String owner=userId(auth); String actorRole=role(auth); String id=quizzes.create(input,owner,!"ADMIN".equals(actorRole)); String status=quizzes.approvalStatus(id); audit.record(owner,actorRole,status.equals("PENDING")?"QUIZ_SUBMITTED_FOR_APPROVAL":"QUIZ_CREATED","QUIZ",id,input.title()); return Map.of("id",id,"approvalStatus",status); }
        catch(IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,e.getMessage()); }
    }
    @PutMapping("/{id}") @Operation(summary = "Atualizar um quiz próprio")
    public void update(@PathVariable String id,@Valid @RequestBody QuizRepository.QuizInput input,Authentication auth) {
        try { String owner=userId(auth); if(!quizzes.update(id,input,owner))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado"); audit.record(owner,role(auth),"QUIZ_UPDATED","QUIZ",id,input.title()); }
        catch(IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,e.getMessage()); }
    }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Operation(summary = "Arquivar/remover um quiz próprio")
    public void delete(@PathVariable String id,Authentication auth) { String owner=userId(auth); if(!quizzes.deleteOwned(id,owner))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado"); audit.record(owner,role(auth),"QUIZ_DELETED","QUIZ",id,""); }

    private String userId(Authentication auth) {
        if(auth==null||!(auth.getPrincipal() instanceof TokenService.Claims claims))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims.id();
    }

    private String role(Authentication auth) {
        return ((TokenService.Claims)auth.getPrincipal()).role();
    }
}


