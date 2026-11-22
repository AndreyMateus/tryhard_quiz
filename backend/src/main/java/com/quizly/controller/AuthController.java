package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Autenticação", description = "Cadastro, login e consulta da sessão atual.")
public class AuthController {
    public record RegisterRequest(
        @NotBlank @Size(min=2,max=80) String name,
        @Email @NotBlank @Size(max=254) String email,
        @NotBlank @Pattern(regexp="(?=.*[A-Za-z])(?=.*\\d).{10,72}",message="Use uma senha com 10 a 72 caracteres, incluindo letras e números") String password,
        @Pattern(regexp="USER|ADMIN",message="Cargo inválido") String role,
        @Size(max=128) String adminInviteCode
    ) {}
    public record LoginRequest(@Email @NotBlank @Size(max=254) String email,@NotBlank @Size(max=72) String password) {}
    public record UserView(String id,String name,String email,String role,String avatarDataUrl,String equippedBorder,String equippedFont) {}
    public record AuthResponse(String token,UserView user) {}
    private record LoginRow(UserView user,String passwordHash) {}

    private final com.quizly.repository.UserRepository users;
    private final PasswordEncoder passwords;
    private final TokenService tokens;
    private final AuditRepository audit;
    private final String adminRegistrationCode;

    public AuthController(com.quizly.repository.UserRepository users,PasswordEncoder passwords,TokenService tokens,AuditRepository audit,Environment environment) {
        this.users=users;
        this.passwords=passwords;
        this.tokens=tokens;
        this.audit=audit;
        this.adminRegistrationCode=environment.getProperty("quiz.security.admin-registration-code","");
    }

    @PostMapping("/register")
    @Operation(summary = "Criar uma conta", description = "Cria uma conta USER. Para escolher ADMIN é necessário enviar um código de convite válido configurado no servidor.")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        String name=request.name().trim();
        String email=request.email().trim().toLowerCase(Locale.ROOT);
        String role=request.role()==null?"USER":request.role().trim().toUpperCase(Locale.ROOT);
        if (name.length()<2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe um nome com pelo menos 2 caracteres");
        if ("ADMIN".equals(role) && !validAdminCode(request.adminInviteCode())) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Código de convite administrativo inválido");
        if (users.existsByEmail(email)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Este e-mail já está cadastrado");
        String id=UUID.randomUUID().toString();
        users.create(id,name,email,passwords.encode(request.password()),role);
        audit.record(id,role,"ACCOUNT_CREATED","USER",id,"role="+role);
        return response(new UserView(id,name,email,role,null,null,null));
    }

    @PostMapping("/login")
    @Operation(summary = "Entrar", description = "Valida e-mail e senha e retorna um token Bearer JWT válido por 24 horas.")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        String email=request.email().trim().toLowerCase(Locale.ROOT);
        var authOpt=users.findAuthByEmail(email);
        if(authOpt.isEmpty() || !passwords.matches(request.password(),authOpt.get().passwordHash())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"E-mail ou senha incorretos");
        var userAuth=authOpt.get();
        UserView user=new UserView(userAuth.id(),userAuth.name(),userAuth.email(),userAuth.role(),null,null,null);
        audit.record(user.id(),user.role(),"AUTH_LOGIN","USER",user.id(),"");
        return response(user);
    }

    @GetMapping("/me")
    @Operation(summary = "Consultar a sessão atual")
    @SecurityRequirement(name = "BearerAuth")
    public UserView me(Authentication authentication) {
        if(authentication==null || !(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return users.findProfileById(claims.id())
            .map(p->new UserView(p.id(),p.name(),p.email(),p.role(),p.avatarDataUrl(),p.equippedBorder(),p.equippedFont()))
            .orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    private boolean validAdminCode(String supplied) {
        if(adminRegistrationCode==null || adminRegistrationCode.isBlank() || supplied==null) return false;
        return MessageDigest.isEqual(adminRegistrationCode.getBytes(StandardCharsets.UTF_8),supplied.getBytes(StandardCharsets.UTF_8));
    }

    private AuthResponse response(UserView user) {
        var profile=users.findProfileById(user.id()).orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        UserView enriched=new UserView(user.id(),user.name(),user.email(),user.role(),profile.avatarDataUrl(),profile.equippedBorder(),profile.equippedFont());
        Integer version=users.findTokenVersion(user.id());
        String token=tokens.create(new TokenService.Claims(user.id(),user.email(),user.role(),Instant.now().plusSeconds(86400).getEpochSecond(),version==null?0:version));
        return new AuthResponse(token,enriched);
    }
}



