package com.quizly.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/** Lightweight per-instance limits for public endpoints on the local SQLite deployment. */
public class ApiRateLimitFilter extends OncePerRequestFilter {
    private record Rule(String key, int maximum, long windowMillis) {}
    private record Window(long startedAt, int count) {}

    private static final long MINUTE = 60_000L;
    private static final long HOUR = 60 * MINUTE;
    private static final long MAX_WINDOW = HOUR;
    private static final int MAX_TRACKED_CLIENTS = 25_000;

    private final int loginPerMinute;
    private final int registerPerHour;
    private final int attemptStartPerMinute;
    private final int attemptSubmitPerMinute;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final AtomicInteger requestCount = new AtomicInteger();

    public ApiRateLimitFilter() { this(12,20,30,60); }

    public ApiRateLimitFilter(int loginPerMinute,int registerPerHour,int attemptStartPerMinute,int attemptSubmitPerMinute) {
        if(loginPerMinute<1||registerPerHour<1||attemptStartPerMinute<1||attemptSubmitPerMinute<1) throw new IllegalArgumentException("Rate limits must be positive");
        this.loginPerMinute=loginPerMinute;
        this.registerPerHour=registerPerHour;
        this.attemptStartPerMinute=attemptStartPerMinute;
        this.attemptSubmitPerMinute=attemptSubmitPerMinute;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        Rule rule = ruleFor(request);
        if (rule == null) {
            chain.doFilter(request, response);
            return;
        }

        long now = System.currentTimeMillis();
        String clientKey = rule.key() + ":" + request.getRemoteAddr();
        Window current = windows.compute(clientKey, (key, previous) -> {
            if (previous == null || now - previous.startedAt() >= rule.windowMillis()) {
                return new Window(now, 1);
            }
            return new Window(previous.startedAt(), Math.min(previous.count() + 1, rule.maximum() + 1));
        });

        int seen = requestCount.incrementAndGet();
        if ((seen & 255) == 0 || windows.size() >= MAX_TRACKED_CLIENTS) cleanup(now);

        if (current.count() > rule.maximum()) {
            long remaining = rule.windowMillis() - (now - current.startedAt());
            long retryAfter = Math.max(1, (remaining + 999) / 1000);
            response.setStatus(429);
            response.setHeader("Retry-After", Long.toString(retryAfter));
            response.setHeader("Cache-Control", "no-store");
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write("{\"message\":\"Muitas requisições. Aguarde e tente novamente.\"}");
            return;
        }

        chain.doFilter(request, response);
    }

    private Rule ruleFor(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) return null;
        String path = request.getRequestURI();
        if ("/api/auth/login".equals(path)) return new Rule("login", loginPerMinute, MINUTE);
        if ("/api/auth/register".equals(path)) return new Rule("register", registerPerHour, HOUR);
        if ("/api/attempts/start".equals(path)) return new Rule("attempt-start", attemptStartPerMinute, MINUTE);
        if (path.startsWith("/api/attempts/") && path.endsWith("/submit")) return new Rule("attempt-submit", attemptSubmitPerMinute, MINUTE);
        return null;
    }

    private void cleanup(long now) {
        windows.entrySet().removeIf(entry -> now - entry.getValue().startedAt() >= MAX_WINDOW);
    }
}
