package com.quizly.controller;

import com.quizly.service.TeacherClassService;
import com.quizly.service.TokenService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/classes")
public class TeacherClassController {
    public record CreateClass(@NotBlank @Size(max=80) String name) {}
    public record JoinClass(@NotBlank @Size(max=20) String code) {}
    public record AssignQuiz(@NotBlank String quizId) {}

    private final TeacherClassService classes;
    public TeacherClassController(TeacherClassService classes) { this.classes=classes; }

    @GetMapping
    public List<TeacherClassService.Classroom> list(Authentication authentication) { return classes.list(userId(authentication)); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TeacherClassService.Classroom create(@Valid @RequestBody CreateClass request,Authentication authentication) {
        return classes.create(userId(authentication),request.name());
    }

    @PostMapping("/join")
    public TeacherClassService.Classroom join(@Valid @RequestBody JoinClass request,Authentication authentication) {
        return classes.join(userId(authentication),request.code());
    }

    @GetMapping("/{classId}")
    public TeacherClassService.ClassroomDetail detail(@PathVariable String classId,Authentication authentication) {
        return classes.detail(classId,userId(authentication));
    }

    @GetMapping("/{classId}/dashboard")
    public TeacherClassService.Dashboard dashboard(@PathVariable String classId,Authentication authentication) {
        TokenService.Claims claims=claims(authentication);
        return classes.dashboard(classId,claims.id(),"ADMIN".equals(claims.role()));
    }

    @PostMapping("/{classId}/quizzes")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void assign(@PathVariable String classId,@Valid @RequestBody AssignQuiz request,Authentication authentication) {
        classes.assignQuiz(classId,request.quizId(),userId(authentication));
    }

    @DeleteMapping("/{classId}/quizzes/{quizId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable String classId,@PathVariable String quizId,Authentication authentication) {
        classes.removeQuiz(classId,quizId,userId(authentication));
    }

    private String userId(Authentication authentication) { return claims(authentication).id(); }
    private TokenService.Claims claims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims;
    }
}
