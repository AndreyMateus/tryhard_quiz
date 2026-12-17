package com.quizly.controller;

import com.quizly.service.TokenService;
import com.quizly.service.NotificationStreamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
@Tag(name = "Notificações", description = "Avisos do sistema enviados pela equipe administrativa.")
@SecurityRequirement(name = "BearerAuth")
public class NotificationController {
    public record Notification(String id, String title, String message, String createdAt, boolean read) {}
    public record NotificationList(List<Notification> notifications, int unreadCount) {}

    private final JdbcTemplate jdbc;
    private final NotificationStreamService stream;

    public NotificationController(JdbcTemplate jdbc,NotificationStreamService stream) { this.jdbc=jdbc;this.stream=stream; }

    @GetMapping(path="/stream",produces=org.springframework.http.MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(summary = "Receber eventos de notificação em tempo real")
    public SseEmitter stream(Authentication auth) { return stream.subscribe(userId(auth)); }

    @GetMapping
    @Operation(summary = "Consultar minhas notificações")
    public NotificationList list(Authentication auth) {
        String userId=userId(auth);
        List<Notification> notifications=jdbc.query(
            "SELECT n.id,n.title,n.message,n.created_at,CASE WHEN r.notification_id IS NULL THEN 0 ELSE 1 END is_read " +
                "FROM system_notifications n LEFT JOIN user_notification_reads r ON r.notification_id=n.id AND r.user_id=? " +
                "ORDER BY n.created_at DESC,n.id DESC LIMIT 50",
            (rs,row)->new Notification(rs.getString("id"),rs.getString("title"),rs.getString("message"),rs.getString("created_at"),rs.getInt("is_read")!=0),userId);
        Integer unread=jdbc.queryForObject("SELECT COUNT(*) FROM system_notifications n WHERE NOT EXISTS (SELECT 1 FROM user_notification_reads r WHERE r.notification_id=n.id AND r.user_id=?)",Integer.class,userId);
        return new NotificationList(notifications,unread==null?0:unread);
    }

    @PostMapping("/{notificationId}/read")
    @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Marcar notificação como lida")
    public void markRead(@PathVariable String notificationId, Authentication auth) {
        String userId=userId(auth);
        Integer exists=jdbc.queryForObject("SELECT COUNT(*) FROM system_notifications WHERE id=?",Integer.class,notificationId);
        if(exists==null||exists==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Notificação não encontrada");
        jdbc.update("INSERT IGNORE INTO user_notification_reads(notification_id,user_id) VALUES(?,?)",notificationId,userId);
        stream.publish("notification-read",notificationId);
    }

    private String userId(Authentication auth) {
        if(auth==null || !(auth.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims.id();
    }
}
