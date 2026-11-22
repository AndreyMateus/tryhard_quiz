package com.quizly.service;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;

/** Counts distinct authenticated users that made a request in the last five minutes. */
@Component
public class ActiveSessionTracker {
    private static final long ACTIVE_WINDOW_MILLIS = Duration.ofMinutes(5).toMillis();
    private final ConcurrentHashMap<String, Long> lastSeenByUser = new ConcurrentHashMap<>();

    public void record(String userId) {
        lastSeenByUser.put(userId, System.currentTimeMillis());
    }

    public int activeUsers() {
        long cutoff = System.currentTimeMillis() - ACTIVE_WINDOW_MILLIS;
        lastSeenByUser.entrySet().removeIf(entry -> entry.getValue() < cutoff);
        return lastSeenByUser.size();
    }
}
