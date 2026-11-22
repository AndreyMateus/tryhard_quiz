package com.quizly.controller;

import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@SecurityRequirement(name = "BearerAuth")
public class ReportController {
    public record CreateRequest(@NotBlank @Pattern(regexp="QUIZ|PLAYER|POST") String targetType, @NotBlank @Size(max=80) String targetId,
                                @NotBlank @Pattern(regexp="INAPPROPRIATE|INCORRECT|SPAM|HARASSMENT|IMPERSONATION|OTHER") String reason,
                                @Size(max=1500) String details) {}
    public record CreateResponse(String id, String status) {}
    public record ReviewRequest(@NotBlank @Pattern(regexp="RESOLVED|DISMISSED") String status, @Size(max=1000) String resolutionNote) {}
    public record ReportRecord(String id,String targetType,String targetId,String targetLabel,String targetContent,String targetAuthorId,String targetAuthorName,
                               String reporterId,String reporterName,String reason,String details,String status,String createdAt,
                               String reviewerName,String reviewedAt,String resolutionNote) {}
    public record ReportPage(List<ReportRecord> items,int page,int size,long totalElements,int totalPages) {}
    public record ReportSummary(long total,long open,long resolved,long dismissed) {}
    private record Target(String label,String authorId) {}

    private final JdbcTemplate jdbc;
    private final AuditRepository audit;

    public ReportController(JdbcTemplate jdbc,AuditRepository audit) { this.jdbc=jdbc; this.audit=audit; }

    @PostMapping("/reports")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary="Denunciar quiz, jogador ou postagem do fórum")
    public CreateResponse create(@Valid @RequestBody CreateRequest request,Authentication authentication) {
        TokenService.Claims reporter=userClaims(authentication);
        String reporterId=reporter.id();
        String type=request.targetType();
        Target target=findTarget(type,request.targetId());
        if("PLAYER".equals(type)&&reporterId.equals(request.targetId())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Você não pode denunciar seu próprio perfil.");
        Integer existing=jdbc.queryForObject("SELECT COUNT(*) FROM content_reports WHERE reporter_id=? AND target_type=? AND target_id=? AND status='OPEN'",Integer.class,reporterId,type,request.targetId());
        if(existing!=null&&existing>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Você já enviou uma denúncia aberta para este conteúdo.");
        String id=UUID.randomUUID().toString();
        try {
            jdbc.update("INSERT INTO content_reports(id,target_type,target_id,target_label,target_author_id,reporter_id,reason,details) VALUES(?,?,?,?,?,?,?,?)",
                id,type,request.targetId(),target.label(),target.authorId(),reporterId,request.reason(),request.details()==null?"":request.details().trim());
        } catch(DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Você já enviou uma denúncia aberta para este conteúdo.");
        }
        audit.record(reporterId,reporter.role(),"REPORT_SUBMITTED",type,request.targetId(),"reportId="+id+";reason="+request.reason());
        return new CreateResponse(id,"OPEN");
    }

    @GetMapping("/admin/reports")
    @Operation(summary="Listar denúncias para revisão")
    public ReportPage list(@RequestParam(defaultValue="OPEN") String status,@RequestParam(defaultValue="ALL") String type,
                           @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="50") int size,
                           @RequestParam(defaultValue="") String search) {
        String normalizedStatus=status.toUpperCase();
        String normalizedType=type.toUpperCase();
        if(!List.of("OPEN","RESOLVED","DISMISSED","ALL").contains(normalizedStatus)||!List.of("QUIZ","PLAYER","POST","ALL").contains(normalizedType)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Filtro de denúncia inválido.");
        int pageSize=Math.max(1,Math.min(size,100));
        String searchTerm="%"+search.trim().toLowerCase()+"%";
        String from=" FROM content_reports r LEFT JOIN users reporter ON reporter.id=r.reporter_id LEFT JOIN users reviewer ON reviewer.id=r.reviewed_by LEFT JOIN users target_player ON r.target_type='PLAYER' AND target_player.id=r.target_id LEFT JOIN quizzes target_quiz ON r.target_type='QUIZ' AND target_quiz.id=r.target_id LEFT JOIN forum_posts target_post ON r.target_type='POST' AND target_post.id=r.target_id LEFT JOIN users target_author ON target_author.id=COALESCE(target_quiz.author_id,target_post.author_id,r.target_author_id)";
        String where=" WHERE (?='ALL' OR r.status=?) AND (?='ALL' OR r.target_type=?) AND (?='' OR lower(r.target_label) LIKE ? OR lower(COALESCE(target_quiz.title,target_player.name,target_post.content,'')) LIKE ? OR lower(COALESCE(target_author.name,'')) LIKE ? OR lower(COALESCE(reporter.name,'')) LIKE ? OR lower(r.details) LIKE ?)";
        Long total=jdbc.queryForObject("SELECT COUNT(*)"+from+where,Long.class,normalizedStatus,normalizedStatus,normalizedType,normalizedType,search.trim(),searchTerm,searchTerm,searchTerm,searchTerm,searchTerm);
        int totalPages=(int)Math.ceil((double)(total==null?0:total)/pageSize);
        int actualPage=totalPages==0?0:Math.max(0,Math.min(page,totalPages-1));
        List<ReportRecord> records=jdbc.query("SELECT r.id,r.target_type,r.target_id,r.target_label,target_post.content target_content,COALESCE(target_quiz.author_id,target_post.author_id,r.target_author_id) target_author_id,target_author.name target_author_name,r.reporter_id,reporter.name reporter_name,r.reason,r.details,r.status,r.created_at,reviewer.name reviewer_name,r.reviewed_at,r.resolution_note"+from+where+
            " ORDER BY CASE r.status WHEN 'OPEN' THEN 0 WHEN 'RESOLVED' THEN 1 ELSE 2 END,r.created_at DESC LIMIT ? OFFSET ?",
            (rs,n)->new ReportRecord(rs.getString("id"),rs.getString("target_type"),rs.getString("target_id"),rs.getString("target_label"),rs.getString("target_content"),rs.getString("target_author_id"),rs.getString("target_author_name"),rs.getString("reporter_id"),rs.getString("reporter_name"),rs.getString("reason"),rs.getString("details"),rs.getString("status"),rs.getString("created_at"),rs.getString("reviewer_name"),rs.getString("reviewed_at"),rs.getString("resolution_note")),
            normalizedStatus,normalizedStatus,normalizedType,normalizedType,search.trim(),searchTerm,searchTerm,searchTerm,searchTerm,searchTerm,pageSize,actualPage*pageSize);
        return new ReportPage(records,actualPage,pageSize,total==null?0:total,totalPages);
    }

    @GetMapping("/admin/reports/summary")
    @Operation(summary="Contagem de denúncias por situação")
    public ReportSummary summary() {
        Long total=jdbc.queryForObject("SELECT COUNT(*) FROM content_reports",Long.class);
        Long open=jdbc.queryForObject("SELECT COUNT(*) FROM content_reports WHERE status='OPEN'",Long.class);
        Long resolved=jdbc.queryForObject("SELECT COUNT(*) FROM content_reports WHERE status='RESOLVED'",Long.class);
        Long dismissed=jdbc.queryForObject("SELECT COUNT(*) FROM content_reports WHERE status='DISMISSED'",Long.class);
        return new ReportSummary(value(total),value(open),value(resolved),value(dismissed));
    }

    @PatchMapping("/admin/reports/{id}")
    @Operation(summary="Encerrar uma denúncia")
    public ReportRecord review(@PathVariable String id,@Valid @RequestBody ReviewRequest request,Authentication authentication) {
        String adminId=userId(authentication);
        String status=request.status();
        int updated=jdbc.update("UPDATE content_reports SET status=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,resolution_note=? WHERE id=?",
            status,adminId,request.resolutionNote()==null?"":request.resolutionNote().trim(),id);
        if(updated==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Denúncia não encontrada.");
        ReportRecord report=loadOne(id);
        audit.record(adminId,"ADMIN",status.equals("RESOLVED")?"REPORT_RESOLVED":"REPORT_DISMISSED",report.targetType(),report.targetId(),"reportId="+id);
        return report;
    }

    private ReportRecord loadOne(String id) {
        return jdbc.query("SELECT r.id,r.target_type,r.target_id,r.target_label,target_post.content target_content,COALESCE(target_quiz.author_id,target_post.author_id,r.target_author_id) target_author_id,target_author.name target_author_name,r.reporter_id,reporter.name reporter_name,r.reason,r.details,r.status,r.created_at,reviewer.name reviewer_name,r.reviewed_at,r.resolution_note FROM content_reports r LEFT JOIN users reporter ON reporter.id=r.reporter_id LEFT JOIN users reviewer ON reviewer.id=r.reviewed_by LEFT JOIN users target_player ON r.target_type='PLAYER' AND target_player.id=r.target_id LEFT JOIN quizzes target_quiz ON r.target_type='QUIZ' AND target_quiz.id=r.target_id LEFT JOIN forum_posts target_post ON r.target_type='POST' AND target_post.id=r.target_id LEFT JOIN users target_author ON target_author.id=COALESCE(target_quiz.author_id,target_post.author_id,r.target_author_id) WHERE r.id=?",
            rs->rs.next()?new ReportRecord(rs.getString("id"),rs.getString("target_type"),rs.getString("target_id"),rs.getString("target_label"),rs.getString("target_content"),rs.getString("target_author_id"),rs.getString("target_author_name"),rs.getString("reporter_id"),rs.getString("reporter_name"),rs.getString("reason"),rs.getString("details"),rs.getString("status"),rs.getString("created_at"),rs.getString("reviewer_name"),rs.getString("reviewed_at"),rs.getString("resolution_note")):null,id);
    }

    private Target findTarget(String type,String id) {
        if("QUIZ".equals(type)) {
            List<Target> rows=jdbc.query("SELECT title,author_id FROM quizzes WHERE id=? AND published=1",(rs,n)->new Target(rs.getString("title"),rs.getString("author_id")),id);
            if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz não encontrado.");
            return rows.get(0);
        }
        if("POST".equals(type)) {
            List<Target> rows=jdbc.query("SELECT content,author_id FROM forum_posts WHERE id=?",(rs,n)->{String content=rs.getString("content");String label=content.length()>80?content.substring(0,77)+"…":content;return new Target(label,rs.getString("author_id"));},id);
            if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Postagem não encontrada.");
            return rows.get(0);
        }
        List<String> names=jdbc.query("SELECT name FROM users WHERE id=?",(rs,n)->rs.getString(1),id);
        if(names.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Perfil não encontrado.");
        return new Target(names.get(0),null);
    }

    private String userId(Authentication authentication) {
        return userClaims(authentication).id();
    }

    private TokenService.Claims userClaims(Authentication authentication) {
        if(authentication==null||!(authentication.getPrincipal() instanceof TokenService.Claims claims)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return claims;
    }

    private long value(Long value) { return value==null?0:value; }
}
