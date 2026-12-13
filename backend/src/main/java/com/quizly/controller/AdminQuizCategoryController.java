package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/quiz-categories")
public class AdminQuizCategoryController {
    public record CategoryInput(@NotBlank @Size(max=60) String name) {}
    public record ActiveInput(boolean active) {}
    public record Category(String id,String name,boolean active,int quizCount,String createdAt) {}

    private final JdbcTemplate jdbc;
    private final AuditRepository audit;

    public AdminQuizCategoryController(JdbcTemplate jdbc,AuditRepository audit) { this.jdbc=jdbc;this.audit=audit; }

    @GetMapping
    public List<Category> list() {
        return jdbc.query("SELECT c.id,c.name,c.active,c.created_at,(SELECT COUNT(*) FROM quizzes q WHERE lower(q.category)=lower(c.name)) quiz_count FROM quiz_categories c ORDER BY c.name",
            (rs,n)->new Category(rs.getString("id"),rs.getString("name"),rs.getBoolean("active"),rs.getInt("quiz_count"),rs.getString("created_at")));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Category create(@Valid @RequestBody CategoryInput request,Authentication authentication) {
        TokenService.Claims admin=admin(authentication);
        String name=normalizedName(request.name());
        ensureNameAvailable(name,null);
        String id=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO quiz_categories(id,name,active) VALUES(?,?,1)",id,name);
        audit.record(admin.id(),admin.role(),"QUIZ_CATEGORY_CREATED","QUIZ_CATEGORY",id,"name="+name);
        return find(id);
    }

    @PutMapping("/{id}")
    @Transactional
    public Category rename(@PathVariable String id,@Valid @RequestBody CategoryInput request,Authentication authentication) {
        TokenService.Claims admin=admin(authentication);
        Category before=findOrNotFound(id);
        String name=normalizedName(request.name());
        ensureNameAvailable(name,id);
        jdbc.update("UPDATE quiz_categories SET name=? WHERE id=?",name,id);
        jdbc.update("UPDATE quizzes SET category=? WHERE lower(category)=lower(?)",name,before.name());
        audit.record(admin.id(),admin.role(),"QUIZ_CATEGORY_RENAMED","QUIZ_CATEGORY",id,"from="+before.name()+";to="+name);
        return find(id);
    }

    @PatchMapping("/{id}/status")
    public Category setActive(@PathVariable String id,@RequestBody ActiveInput request,Authentication authentication) {
        TokenService.Claims admin=admin(authentication);
        Category before=findOrNotFound(id);
        jdbc.update("UPDATE quiz_categories SET active=? WHERE id=?",request.active()?1:0,id);
        audit.record(admin.id(),admin.role(),request.active()?"QUIZ_CATEGORY_ACTIVATED":"QUIZ_CATEGORY_DEACTIVATED","QUIZ_CATEGORY",id,"name="+before.name());
        return find(id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id,Authentication authentication) {
        TokenService.Claims admin=admin(authentication);
        Category category=findOrNotFound(id);
        if(category.quizCount()>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta categoria está vinculada a quizzes. Desative-a para ocultá-la dos novos cadastros.");
        jdbc.update("DELETE FROM quiz_categories WHERE id=?",id);
        audit.record(admin.id(),admin.role(),"QUIZ_CATEGORY_DELETED","QUIZ_CATEGORY",id,"name="+category.name());
    }

    private Category find(String id) {
        return jdbc.queryForObject("SELECT c.id,c.name,c.active,c.created_at,(SELECT COUNT(*) FROM quizzes q WHERE lower(q.category)=lower(c.name)) quiz_count FROM quiz_categories c WHERE c.id=?",
            (rs,n)->new Category(rs.getString("id"),rs.getString("name"),rs.getBoolean("active"),rs.getInt("quiz_count"),rs.getString("created_at")),id);
    }

    private Category findOrNotFound(String id) {
        List<Category> found=jdbc.query("SELECT c.id,c.name,c.active,c.created_at,(SELECT COUNT(*) FROM quizzes q WHERE lower(q.category)=lower(c.name)) quiz_count FROM quiz_categories c WHERE c.id=?",
            (rs,n)->new Category(rs.getString("id"),rs.getString("name"),rs.getBoolean("active"),rs.getInt("quiz_count"),rs.getString("created_at")),id);
        if(found.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Categoria não encontrada.");
        return found.get(0);
    }

    private void ensureNameAvailable(String name,String currentId) {
        Integer count=currentId==null
            ?jdbc.queryForObject("SELECT COUNT(*) FROM quiz_categories WHERE lower(name)=lower(?)",Integer.class,name)
            :jdbc.queryForObject("SELECT COUNT(*) FROM quiz_categories WHERE lower(name)=lower(?) AND id<>?",Integer.class,name,currentId);
        if(count!=null&&count>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Já existe uma categoria com esse nome.");
    }

    private String normalizedName(String raw) {
        String name=raw==null?"":raw.trim();
        if(name.length()<2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"O nome da categoria precisa ter pelo menos 2 caracteres.");
        return name;
    }

    private TokenService.Claims admin(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if(!"ADMIN".equals(claims.role())) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return claims;
    }
}
