package com.quizly.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class UserRepository {
    public record UserAuth(String id, String name, String email, String passwordHash, String role, int tokenVersion) {}
    public record UserProfile(String id, String name, String email, String role, String createdAt, String avatarDataUrl, String equippedBorder, String equippedFont, String publicBio, String instagramUrl, String youtubeUrl, String twitchUrl, String publicCoverDataUrl) {}

    private final JdbcTemplate jdbc;

    public UserRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean existsByEmail(String email) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email);
        return count != null && count > 0;
    }

    public boolean existsByEmailAndNotId(String email, String id) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=? AND id<>?", Integer.class, email, id);
        return count != null && count > 0;
    }

    public boolean existsById(String id) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id=?", Integer.class, id);
        return count != null && count > 0;
    }

    public void create(String id, String name, String email, String passwordHash, String role) {
        jdbc.update("INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)", id, name, email, passwordHash, role);
    }

    public Optional<UserAuth> findAuthByEmail(String email) {
        List<UserAuth> list = jdbc.query(
            "SELECT id,name,email,password_hash,role,token_version FROM users WHERE email=?",
            (rs, n) -> new UserAuth(rs.getString("id"), rs.getString("name"), rs.getString("email"), rs.getString("password_hash"), rs.getString("role"), rs.getInt("token_version")),
            email
        );
        return list.stream().findFirst();
    }

    public Optional<UserProfile> findProfileById(String id) {
        List<UserProfile> list = jdbc.query(
            "SELECT id,name,email,role,created_at,avatar_data_url,equipped_border,equipped_font,public_bio,instagram_url,youtube_url,twitch_url,public_cover_data_url FROM users WHERE id=?",
            (rs, n) -> new UserProfile(rs.getString("id"), rs.getString("name"), rs.getString("email"), rs.getString("role"), rs.getString("created_at"), rs.getString("avatar_data_url"),rs.getString("equipped_border"),rs.getString("equipped_font"),rs.getString("public_bio"),rs.getString("instagram_url"),rs.getString("youtube_url"),rs.getString("twitch_url"),rs.getString("public_cover_data_url")),
            id
        );
        return list.stream().findFirst();
    }

    public Optional<UserAuth> findAuthById(String id) {
        List<UserAuth> list = jdbc.query(
            "SELECT id,name,email,password_hash,role,token_version FROM users WHERE id=?",
            (rs, n) -> new UserAuth(rs.getString("id"), rs.getString("name"), rs.getString("email"), rs.getString("password_hash"), rs.getString("role"), rs.getInt("token_version")),
            id
        );
        return list.stream().findFirst();
    }

    public String findRoleById(String id) {
        List<String> list = jdbc.query("SELECT role FROM users WHERE id=?", (rs, n) -> rs.getString("role"), id);
        return list.isEmpty() ? "USER" : list.get(0);
    }

    public Integer findTokenVersion(String id) {
        return jdbc.queryForObject("SELECT token_version FROM users WHERE id=?", Integer.class, id);
    }

    public void updateProfile(String id, String name, String email) {
        jdbc.update("UPDATE users SET name=?,email=? WHERE id=?", name, email, id);
    }

    public void updateAvatar(String id, String avatarDataUrl) {
        jdbc.update("UPDATE users SET avatar_data_url=? WHERE id=?", avatarDataUrl, id);
    }

    public void updatePublicCover(String id, String publicCoverDataUrl) {
        jdbc.update("UPDATE users SET public_cover_data_url=? WHERE id=?", publicCoverDataUrl, id);
    }

    public void updatePublicProfile(String id, String bio, String instagramUrl, String youtubeUrl, String twitchUrl) {
        jdbc.update("UPDATE users SET public_bio=?,instagram_url=?,youtube_url=?,twitch_url=? WHERE id=?", bio, instagramUrl, youtubeUrl, twitchUrl, id);
    }

    public void updatePassword(String id, String passwordHash) {
        jdbc.update("UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=?", passwordHash, id);
    }
}
