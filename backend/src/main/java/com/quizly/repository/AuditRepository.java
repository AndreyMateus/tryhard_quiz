package com.quizly.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public class AuditRepository {
    public record Entry(String id, String actorId, String actorRole, String action, String resourceType, String resourceId, String details, String createdAt) {}

    private final JdbcTemplate jdbc;

    public AuditRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void record(String actorId, String actorRole, String action, String resourceType, String resourceId, String details) {
        jdbc.update(
            "INSERT INTO audit_logs(id,actor_id,actor_role,action,resource_type,resource_id,details) VALUES(?,?,?,?,?,?,?)",
            UUID.randomUUID().toString(),
            actorId,
            actorRole == null ? "SYSTEM" : actorRole,
            action,
            resourceType,
            resourceId,
            details == null ? "" : details.substring(0, Math.min(details.length(), 500))
        );
    }

    public List<Entry> forUser(String userId) {
        return jdbc.query(
            "SELECT id,actor_id,actor_role,action,resource_type,resource_id,details,created_at FROM audit_logs WHERE actor_id=? ORDER BY created_at DESC,id DESC",
            (rs, row) -> new Entry(rs.getString("id"), rs.getString("actor_id"), rs.getString("actor_role"), rs.getString("action"), rs.getString("resource_type"), rs.getString("resource_id"), rs.getString("details"), rs.getString("created_at")),
            userId
        );
    }

    public List<Entry> all() {
        return jdbc.query(
            "SELECT id,actor_id,actor_role,action,resource_type,resource_id,details,created_at FROM audit_logs ORDER BY created_at DESC,id DESC",
            (rs, row) -> new Entry(rs.getString("id"), rs.getString("actor_id"), rs.getString("actor_role"), rs.getString("action"), rs.getString("resource_type"), rs.getString("resource_id"), rs.getString("details"), rs.getString("created_at"))
        );
    }

    public int count() {
        Integer result = jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs", Integer.class);
        return result == null ? 0 : result;
    }
}



