package com.quizly.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class ApiRateLimitFilterTest {
    @Test
    void blocksLoginRequestsAfterThePerMinuteLimit() throws Exception {
        ApiRateLimitFilter filter = new ApiRateLimitFilter();
        AtomicInteger passed = new AtomicInteger();
        MockHttpServletResponse lastResponse = null;

        for (int index = 0; index < 13; index++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
            request.setRemoteAddr("192.0.2.10");
            MockHttpServletResponse response = new MockHttpServletResponse();
            filter.doFilter(request, response, (req, res) -> passed.incrementAndGet());
            lastResponse = response;
        }

        assertEquals(12, passed.get());
        assertEquals(429, lastResponse.getStatus());
        assertNotNull(lastResponse.getHeader("Retry-After"));
    }

    @Test
    void doesNotLimitContinuousReelAnswers() throws Exception {
        ApiRateLimitFilter filter = new ApiRateLimitFilter();
        AtomicInteger passed = new AtomicInteger();

        for (int index = 0; index < 80; index++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/reels/sessions/session-1/answers");
            request.setRemoteAddr("192.0.2.11");
            MockHttpServletResponse response = new MockHttpServletResponse();
            filter.doFilter(request, response, (req, res) -> passed.incrementAndGet());
            assertEquals(200, response.getStatus());
        }

        assertEquals(80, passed.get());
    }

    @Test
    void usesConfiguredAuthenticationLimit() throws Exception {
        ApiRateLimitFilter filter = new ApiRateLimitFilter(2,5,30,60);
        AtomicInteger passed = new AtomicInteger();
        MockHttpServletResponse lastResponse = null;

        for (int index = 0; index < 3; index++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/login");
            request.setRemoteAddr("192.0.2.12");
            MockHttpServletResponse response = new MockHttpServletResponse();
            filter.doFilter(request, response, (req, res) -> passed.incrementAndGet());
            lastResponse = response;
        }

        assertEquals(2, passed.get());
        assertEquals(429, lastResponse.getStatus());
    }
}
