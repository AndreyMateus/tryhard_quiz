package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import com.quizly.service.NotificationStreamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;
import java.util.List;

@RestController
@RequestMapping("/api/admin/notifications")
@Tag(name = "Administração de notificações", description = "Criação de avisos globais para os usuários.")
@SecurityRequirement(name = "BearerAuth")
public class AdminNotificationController {
    public record CreateNotification(@NotBlank @Size(max=100) String title, @NotBlank @Size(max=4000) String message) {}
    public record CreatedNotification(String id, String title, String message, String createdAt) {}

    private final JdbcTemplate jdbc;
    private final AuditRepository audit;
    private final NotificationStreamService notificationStream;

    public AdminNotificationController(JdbcTemplate jdbc, AuditRepository audit,NotificationStreamService notificationStream) { this.jdbc=jdbc; this.audit=audit;this.notificationStream=notificationStream; }

    @PostMapping
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Enviar notificação do sistema para todos os usuários")
    public CreatedNotification create(@Valid @RequestBody CreateNotification request, Authentication auth) {
        TokenService.Claims admin=(TokenService.Claims)auth.getPrincipal();
        String id=UUID.randomUUID().toString();
        String title=request.title().trim();
        String message=request.message().trim();
        if(title.isBlank()||message.isBlank()) throw new org.springframework.web.server.ResponseStatusException(HttpStatus.BAD_REQUEST,"Informe um título e uma mensagem.");
        jdbc.update("INSERT INTO system_notifications(id,title,message,created_by) VALUES(?,?,?,?)",id,title,message,admin.id());
        String createdAt=jdbc.queryForObject("SELECT created_at FROM system_notifications WHERE id=?",String.class,id);
        audit.record(admin.id(),admin.role(),"SYSTEM_NOTIFICATION_SENT","NOTIFICATION",id,"title="+title);
        notificationStream.publish("notification-created",id);
        return new CreatedNotification(id,title,message,createdAt);
    }

    @GetMapping
    @Operation(summary = "Listar notificações enviadas")
    public List<CreatedNotification> list() {
        return jdbc.query("SELECT id,title,message,created_at FROM system_notifications ORDER BY created_at DESC,id DESC",
            (rs,row)->new CreatedNotification(rs.getString("id"),rs.getString("title"),rs.getString("message"),rs.getString("created_at")));
    }

    @DeleteMapping("/{notificationId}")
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remover uma notificação enviada")
    @Transactional
    public void delete(@PathVariable String notificationId, Authentication auth) {
        TokenService.Claims admin=(TokenService.Claims)auth.getPrincipal();
        List<String> titles=jdbc.query("SELECT title FROM system_notifications WHERE id=?",(rs,row)->rs.getString("title"),notificationId);
        if(titles.isEmpty()) throw new org.springframework.web.server.ResponseStatusException(HttpStatus.NOT_FOUND,"Notificação não encontrada.");
        jdbc.update("DELETE FROM user_notification_reads WHERE notification_id=?",notificationId);
        jdbc.update("DELETE FROM system_notifications WHERE id=?",notificationId);
        audit.record(admin.id(),admin.role(),"SYSTEM_NOTIFICATION_DELETED","NOTIFICATION",notificationId,"title="+titles.get(0));
        org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization() {
            @Override public void afterCommit() { notificationStream.publish("notification-deleted",notificationId); }
        });
    }
}
