package com.quizly.security;

import com.quizly.service.TokenService;
import com.quizly.service.ActiveSessionTracker;

import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }

    @Bean SecurityFilterChain securityFilterChain(HttpSecurity http, TokenService tokens, JdbcTemplate jdbc, ActiveSessionTracker sessions,
        @Value("${quiz.rate-limit.login-per-minute:12}") int loginPerMinute,
        @Value("${quiz.rate-limit.register-per-hour:20}") int registerPerHour,
        @Value("${quiz.rate-limit.attempt-start-per-minute:30}") int attemptStartPerMinute,
        @Value("${quiz.rate-limit.attempt-submit-per-minute:60}") int attemptSubmitPerMinute) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers("/docs", "/docs/**", "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs", "/v3/api-docs/**", "/v3/api-docs.yaml").permitAll()
                .requestMatchers("/api/auth/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/settings/quiz-cover").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/public/users/**").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/quizzes","/api/categories").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/forum/posts").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/quizzes/popular").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/leaderboard/**").permitAll()
                .requestMatchers(HttpMethod.POST,"/api/attempts/**").authenticated()
                .requestMatchers(HttpMethod.GET,"/api/attempts/mine").authenticated()
                .requestMatchers("/api/reels/**").authenticated()
                .requestMatchers("/api/my/**","/api/favorites/**","/api/users/**").authenticated()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/actuator/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .addFilterBefore(new BearerTokenFilter(tokens, jdbc, sessions), UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(new ApiRateLimitFilter(loginPerMinute,registerPerHour,attemptStartPerMinute,attemptSubmitPerMinute), BearerTokenFilter.class);
        return http.build();
    }
}


