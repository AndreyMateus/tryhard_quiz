package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/forum/posts")
public class ForumController {
    public record CreatePost(@NotBlank @Size(min=2,max=2000) String content) {}
    public record ForumPost(String id,String authorId,String authorName,String avatarDataUrl,String content,String createdAt) {}

    private final JdbcTemplate jdbc;
    private final AuditRepository audit;

    public ForumController(JdbcTemplate jdbc,AuditRepository audit) { this.jdbc=jdbc;this.audit=audit; }

    @GetMapping
    @Operation(summary="Listar publicações do fórum, opcionalmente filtradas por perfil")
    public List<ForumPost> list(@RequestParam(required=false) String userId,
                                @RequestParam(defaultValue="0") int page,
                                @RequestParam(defaultValue="40") int size) {
        int limit=Math.max(1,Math.min(size,100));
        int offset=Math.max(0,Math.min(page,10000))*limit;
        String sql="SELECT p.id,p.author_id,u.name author_name,u.avatar_data_url,p.content,p.created_at FROM forum_posts p JOIN users u ON u.id=p.author_id "+
            (userId==null||userId.isBlank()?"":"WHERE p.author_id=? ")+"ORDER BY p.created_at DESC,p.id DESC LIMIT ? OFFSET ?";
        if(userId==null||userId.isBlank()) return jdbc.query(sql,(rs,n)->new ForumPost(rs.getString("id"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("avatar_data_url"),rs.getString("content"),rs.getString("created_at")),limit,offset);
        return jdbc.query(sql,(rs,n)->new ForumPost(rs.getString("id"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("avatar_data_url"),rs.getString("content"),rs.getString("created_at")),userId,limit,offset);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary="Publicar uma postagem vinculada ao perfil público do jogador")
    public ForumPost create(@Valid @RequestBody CreatePost request,Authentication authentication) {
        TokenService.Claims player=claims(authentication);
        String id=UUID.randomUUID().toString(),content=request.content().trim();
        if(content.length()<2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Escreva uma mensagem com pelo menos 2 caracteres.");
        jdbc.update("INSERT INTO forum_posts(id,author_id,content) VALUES(?,?,?)",id,player.id(),content);
        audit.record(player.id(),player.role(),"FORUM_POST_CREATED","POST",id,"chars="+content.length());
        return jdbc.queryForObject("SELECT p.id,p.author_id,u.name author_name,u.avatar_data_url,p.content,p.created_at FROM forum_posts p JOIN users u ON u.id=p.author_id WHERE p.id=?",
            (rs,n)->new ForumPost(rs.getString("id"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("avatar_data_url"),rs.getString("content"),rs.getString("created_at")),id);
    }

    private TokenService.Claims claims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,"Entre para publicar no fórum.");
        return claims;
    }
}
