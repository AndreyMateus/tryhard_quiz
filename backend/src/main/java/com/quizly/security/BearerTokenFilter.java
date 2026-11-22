package com.quizly.security;

import com.quizly.service.TokenService;
import com.quizly.service.ActiveSessionTracker;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

public class BearerTokenFilter extends OncePerRequestFilter {
    private final TokenService tokens;
    private final JdbcTemplate jdbc;
    private final ActiveSessionTracker sessions;
    public BearerTokenFilter(TokenService tokens, JdbcTemplate jdbc, ActiveSessionTracker sessions) { this.tokens = tokens; this.jdbc = jdbc; this.sessions=sessions; }

    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            TokenService.Claims claims = tokens.verify(header.substring(7));
            if (claims != null) {
                try {
                    Integer currentVersion = jdbc.queryForObject("SELECT token_version FROM users WHERE id=?", Integer.class, claims.id());
                    if (currentVersion != null && currentVersion == claims.tokenVersion()) {
                        var auth = new UsernamePasswordAuthenticationToken(claims, null, List.of(new SimpleGrantedAuthority("ROLE_" + claims.role())));
                        SecurityContextHolder.getContext().setAuthentication(auth);
                        sessions.record(claims.id());
                    }
                } catch (EmptyResultDataAccessException ignored) {
                    SecurityContextHolder.clearContext();
                }
            }
        }
        chain.doFilter(request,response);
    }
}


