package com.quizly.controller;

import com.quizly.repository.AttemptRepository;
import com.quizly.repository.AuditRepository;
import com.quizly.repository.QuizRepository;
import com.quizly.repository.ReelRepository;
import com.quizly.service.ExperienceService;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api")
@Tag(name = "Conta, progresso e favoritos", description = "Dados pessoais, XP, cosméticos, auditoria própria e favoritos.")
@SecurityRequirement(name = "BearerAuth")
public class UserController {
    public record Dashboard(int attemptsCompleted,int accuracyPercent,int quizzesCreated,int favorites,int experience,int level,int reelSessions,int reelCorrect,int reelIncorrect,int reelBestCombo,int reelExperience,List<AttemptRepository.AttemptSummary> recentAttempts,List<QuizRepository.QuizCard> myQuizzes) {}
    public record Profile(String id,String name,String email,String role,String createdAt,int attemptsCompleted,int accuracyPercent,int quizzesCreated,int favorites,ExperienceService.ProfileProgress progress,String avatarDataUrl,String publicBio,String instagramUrl,String youtubeUrl,String twitchUrl,String publicCoverDataUrl) {}
    public record AvatarUpdate(@NotNull @Size(max=700_000) String avatarDataUrl) {}
    public record AvatarResponse(String avatarDataUrl) {}
    public record PublicCoverUpdate(@NotNull @Size(max=700_000) String publicCoverDataUrl) {}
    public record PublicCoverResponse(String publicCoverDataUrl) {}
    public record ProfileUpdate(@NotBlank @Size(min=2,max=80) String name,@Email @NotBlank @Size(max=254) String email,@Size(max=220) String publicBio,@Size(max=250) String instagramUrl,@Size(max=250) String youtubeUrl,@Size(max=250) String twitchUrl) {}
    public record PasswordUpdate(@NotBlank String currentPassword,@NotBlank @Pattern(regexp="(?=.*[A-Za-z])(?=.*\\d).{10,72}",message="Use uma senha com 10 a 72 caracteres, incluindo letras e números") String newPassword) {}
    public record CosmeticUpdate(@Pattern(regexp="border|font") String type,@NotBlank @Size(max=40) String rewardId) {}
    public record PasswordUpdateResponse(String message,String token) {}
    private record UserRow(String id,String name,String email,String role,String createdAt,String passwordHash,int tokenVersion) {}

    private final AttemptRepository attempts;
    private final QuizRepository quizzes;
    private final ReelRepository reels;
    private final com.quizly.repository.UserRepository users;
    private final AuditRepository audit;
    private final ExperienceService experience;
    private final PasswordEncoder passwords;
    private final TokenService tokens;

    public UserController(AttemptRepository attempts,QuizRepository quizzes,ReelRepository reels,com.quizly.repository.UserRepository users,AuditRepository audit,
                          ExperienceService experience,PasswordEncoder passwords,TokenService tokens) {
        this.attempts=attempts;
        this.quizzes=quizzes;
        this.reels=reels;
        this.users=users;
        this.audit=audit;
        this.experience=experience;
        this.passwords=passwords;
        this.tokens=tokens;
    }

    @GetMapping("/users/me/dashboard")
    @Operation(summary = "Consultar o painel pessoal")
    public Dashboard dashboard(Authentication auth) {
        String userId=userId(auth);
        var history=attempts.history(userId);
        var mine=quizzes.listMine(userId);
        var favorites=quizzes.favoriteIds(userId);
        int totalQuestions=history.stream().mapToInt(AttemptRepository.AttemptSummary::totalQuestions).sum();
        int correct=history.stream().mapToInt(AttemptRepository.AttemptSummary::correctCount).sum();
        int accuracy=totalQuestions==0?0:(int)Math.round(correct*100.0/totalQuestions);
        ExperienceService.ProfileProgress progress=experience.profile(userId);
        ReelRepository.UserStats reelStats=reels.userStats(userId);
        return new Dashboard(history.size(),accuracy,mine.size(),favorites.size(),progress.experience(),progress.level(),reelStats.sessions(),reelStats.correctCount(),reelStats.incorrectCount(),reelStats.bestCombo(),reelStats.totalExperience(),history.stream().limit(5).toList(),mine);
    }

    @GetMapping("/users/me")
    @Operation(summary = "Consultar meu perfil")
    public Profile profile(Authentication auth) {
        String id=userId(auth);
        UserRow user=userRow(id);
        var history=attempts.history(id);
        int questions=history.stream().mapToInt(AttemptRepository.AttemptSummary::totalQuestions).sum();
        int correct=history.stream().mapToInt(AttemptRepository.AttemptSummary::correctCount).sum();
        var publicInfo=users.findProfileById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Perfil não encontrado"));
        return new Profile(user.id(),user.name(),user.email(),user.role(),user.createdAt(),history.size(),
            questions==0?0:(int)Math.round(correct*100.0/questions),quizzes.listMine(id).size(),quizzes.favoriteIds(id).size(),experience.profile(id),publicInfo.avatarDataUrl(),publicInfo.publicBio(),publicInfo.instagramUrl(),publicInfo.youtubeUrl(),publicInfo.twitchUrl(),publicInfo.publicCoverDataUrl());
    }

    @PutMapping("/users/me/profile")
    @Operation(summary = "Atualizar nome e e-mail")
    public Profile updateProfile(@Valid @RequestBody ProfileUpdate update,Authentication auth) {
        String id=userId(auth);
        String name=update.name().trim();
        String email=update.email().trim().toLowerCase(Locale.ROOT);
        String bio=cleanBio(update.publicBio());
        String instagram=cleanSocialUrl(update.instagramUrl());
        String youtube=cleanSocialUrl(update.youtubeUrl());
        String twitch=cleanSocialUrl(update.twitchUrl());
        if(name.length()<2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe um nome com pelo menos 2 caracteres");
        if(users.existsByEmailAndNotId(email,id)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Este e-mail já está em uso");
        UserRow before=userRow(id);
        users.updateProfile(id,name,email);
        users.updatePublicProfile(id,bio,instagram,youtube,twitch);
        String changed=(before.name().equals(name)?"":"name,")+(before.email().equals(email)?"":"email,")+"public_profile";
        audit.record(id,before.role(),"PROFILE_UPDATED","USER",id,changed.isBlank()?"no changes":"fields="+changed);
        return profile(auth);
    }

    @PutMapping("/users/me/avatar")
    @Operation(summary = "Atualizar minha foto de perfil", description = "Recebe uma imagem JPEG em data URL, limitada a 512 KiB, e a associa à conta atual.")
    public AvatarResponse updateAvatar(@Valid @RequestBody AvatarUpdate update,Authentication auth) {
        String prefix="data:image/jpeg;base64,";
        String value=update.avatarDataUrl();
        if(value==null || !value.startsWith(prefix)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Envie uma imagem JPEG válida");
        byte[] bytes;
        try { bytes=java.util.Base64.getDecoder().decode(value.substring(prefix.length())); }
        catch(IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A imagem está em formato inválido"); }
        if(bytes.length<4 || bytes.length>512*1024 || (bytes[0]&0xff)!=0xff || (bytes[1]&0xff)!=0xd8 || (bytes[2]&0xff)!=0xff)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A imagem JPEG deve ter no máximo 512 KiB");
        String id=userId(auth);
        users.updateAvatar(id,value);
        audit.record(id,userRow(id).role(),"PROFILE_UPDATED","USER",id,"fields=avatar");
        return new AvatarResponse(value);
    }

    @DeleteMapping("/users/me/avatar")
    @Operation(summary = "Remover minha foto de perfil")
    public AvatarResponse removeAvatar(Authentication auth) {
        String id=userId(auth);
        users.updateAvatar(id,null);
        audit.record(id,userRow(id).role(),"PROFILE_UPDATED","USER",id,"fields=avatar_removed");
        return new AvatarResponse(null);
    }

    @PutMapping("/users/me/public-cover")
    @Operation(summary = "Atualizar a capa do meu perfil público", description = "Recebe uma imagem JPEG em data URL, limitada a 512 KiB.")
    public PublicCoverResponse updatePublicCover(@Valid @RequestBody PublicCoverUpdate update,Authentication auth) {
        String value=update.publicCoverDataUrl();
        validateJpeg(value);
        String id=userId(auth);
        users.updatePublicCover(id,value);
        audit.record(id,userRow(id).role(),"PROFILE_UPDATED","USER",id,"fields=public_cover");
        return new PublicCoverResponse(value);
    }

    @DeleteMapping("/users/me/public-cover")
    @Operation(summary = "Restaurar a capa padrão do meu perfil público")
    public PublicCoverResponse removePublicCover(Authentication auth) {
        String id=userId(auth);
        users.updatePublicCover(id,null);
        audit.record(id,userRow(id).role(),"PROFILE_UPDATED","USER",id,"fields=public_cover_removed");
        return new PublicCoverResponse(null);
    }

    private void validateJpeg(String value) {
        String prefix="data:image/jpeg;base64,";
        if(value==null || !value.startsWith(prefix)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Envie uma imagem JPEG válida");
        byte[] bytes;
        try { bytes=java.util.Base64.getDecoder().decode(value.substring(prefix.length())); }
        catch(IllegalArgumentException exception) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A imagem está em formato inválido"); }
        if(bytes.length<4 || bytes.length>512*1024 || (bytes[0]&0xff)!=0xff || (bytes[1]&0xff)!=0xd8 || (bytes[2]&0xff)!=0xff)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A imagem JPEG deve ter no máximo 512 KiB");
    }

    @PutMapping("/users/me/password")
    @Operation(summary = "Trocar minha senha")
    public PasswordUpdateResponse changePassword(@Valid @RequestBody PasswordUpdate update,Authentication auth) {
        String id=userId(auth);
        UserRow user=userRow(id);
        if(!passwords.matches(update.currentPassword(),user.passwordHash())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"A senha atual não confere");
        if(passwords.matches(update.newPassword(),user.passwordHash())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Escolha uma senha diferente da atual");
        users.updatePassword(id,passwords.encode(update.newPassword()));
        audit.record(id,user.role(),"PASSWORD_CHANGED","USER",id,"password value omitted");
        String token=tokens.create(new TokenService.Claims(user.id(),user.email(),user.role(),Instant.now().plusSeconds(86400).getEpochSecond(),user.tokenVersion()+1));
        return new PasswordUpdateResponse("Senha atualizada. A sessão anterior foi encerrada.",token);
    }

    @PutMapping("/users/me/cosmetics")
    @Operation(summary = "Equipar recompensa desbloqueada")
    public Profile equipCosmetic(@Valid @RequestBody CosmeticUpdate update,Authentication auth) {
        String id=userId(auth);
        try {
            experience.equip(id,update.type(),update.rewardId());
        } catch(IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,exception.getMessage());
        }
        UserRow user=userRow(id);
        audit.record(id,user.role(),"REWARD_EQUIPPED","REWARD",update.rewardId(),"type="+update.type());
        return profile(auth);
    }

    @GetMapping("/users/me/audit")
    @Operation(summary = "Consultar a auditoria da minha conta")
    public List<AuditRepository.Entry> ownAudit(Authentication auth) {
        return audit.forUser(userId(auth));
    }

    @GetMapping("/favorites/mine")
    public List<String> favorites(Authentication auth) {
        return quizzes.favoriteIds(userId(auth));
    }

    @PostMapping("/favorites/{quizId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void addFavorite(@PathVariable String quizId,Authentication auth) {
        String id=userId(auth);
        try {
            quizzes.addFavorite(id,quizId);
            audit.record(id,userRow(id).role(),"FAVORITE_ADDED","QUIZ",quizId,"");
        } catch(IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,exception.getMessage());
        }
    }

    @DeleteMapping("/favorites/{quizId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeFavorite(@PathVariable String quizId,Authentication auth) {
        String id=userId(auth);
        quizzes.removeFavorite(id,quizId);
        audit.record(id,userRow(id).role(),"FAVORITE_REMOVED","QUIZ",quizId,"");
    }

    private String userId(Authentication auth) {
        if(auth==null || !(auth.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if(!users.existsById(claims.id())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims.id();
    }

    private UserRow userRow(String id) {
        return users.findAuthById(id)
            .map(u->new UserRow(u.id(),u.name(),u.email(),u.role(),"",u.passwordHash(),u.tokenVersion()))
            .orElseThrow(()->new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    private String cleanBio(String bio) { return bio==null?"":bio.trim(); }

    private String cleanSocialUrl(String value) {
        if(value==null||value.isBlank()) return "";
        String candidate=value.trim();
        if(!candidate.matches("(?i)^https?://.*")) candidate="https://"+candidate;
        try {
            java.net.URI uri=java.net.URI.create(candidate);
            String scheme=uri.getScheme();
            if(uri.getHost()==null||!("http".equalsIgnoreCase(scheme)||"https".equalsIgnoreCase(scheme))) throw new IllegalArgumentException();
            return uri.toASCIIString();
        } catch(IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe links válidos para as redes sociais.");
        }
    }
}



