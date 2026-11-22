package com.quizly.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class TeacherClassService {
    public record Classroom(String id,String name,String accessCode,String ownerId,String ownerName,int studentCount,int quizCount,boolean owner,String joinedAt) {}
    public record AssignedQuiz(String id,String title,String category,String difficulty,int questionCount,String assignedAt) {}
    public record ClassroomDetail(Classroom classroom,List<AssignedQuiz> quizzes) {}
    public record StudentProgress(String userId,String name,String avatarDataUrl,int attempts,int averagePercent,int firstPercent,int latestPercent,int changePercent,List<Integer> trend) {}
    public record EngagementStudent(String userId,String name,String avatarDataUrl,String lastActivityAt,int daysSinceActivity,int activeDaysRecent,int activeDaysPrevious,int quizzesRecent,int quizzesPrevious,int abandonedAttempts,int engagementPercent,String attentionLevel,List<String> signals) {}
    public record TopicPerformance(String category,int answers,int accuracyPercent) {}
    public record DifficultQuestion(String questionId,String question,String quizTitle,int answers,int errorCount,int errorPercent) {}
    public record EvolutionPoint(String day,int attempts,int averagePercent) {}
    public record Dashboard(Classroom classroom,List<StudentProgress> students,List<TopicPerformance> topics,List<DifficultQuestion> difficultQuestions,List<EvolutionPoint> evolution,List<EngagementStudent> engagement,int highAttentionCount,int attentionCount) {}

    private final JdbcTemplate jdbc;
    public TeacherClassService(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    @Transactional
    public Classroom create(String ownerId,String name) {
        String normalized=name==null?"":name.trim();
        if(normalized.length()<2||normalized.length()>80) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"O nome da turma deve ter entre 2 e 80 caracteres");
        String id=UUID.randomUUID().toString();
        for(int attempt=0;attempt<5;attempt++) {
            String code=UUID.randomUUID().toString().replace("-","").substring(0,8).toUpperCase();
            try {
                jdbc.update("INSERT INTO learning_classes(id,owner_id,name,access_code) VALUES(?,?,?,?)",id,ownerId,normalized,code);
                jdbc.update("INSERT INTO class_members(class_id,user_id) VALUES(?,?)",id,ownerId);
                return requireClass(id,ownerId);
            } catch(org.springframework.dao.DuplicateKeyException exception) {
                if(attempt==4) throw exception;
            }
        }
        throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,"Não foi possível gerar o código da turma");
    }

    public Classroom join(String userId,String rawCode) {
        String code=rawCode==null?"":rawCode.trim().toUpperCase();
        List<String> ids=jdbc.query("SELECT id FROM learning_classes WHERE access_code=?",(rs,n)->rs.getString(1),code);
        if(ids.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Código de turma não encontrado");
        String classId=ids.get(0);
        jdbc.update("INSERT OR IGNORE INTO class_members(class_id,user_id) VALUES(?,?)",classId,userId);
        return requireClass(classId,userId);
    }

    public List<Classroom> list(String userId) {
        return jdbc.query("""
            SELECT c.id,c.name,CASE WHEN c.owner_id=? THEN c.access_code ELSE '' END access_code,c.owner_id,owner.name owner_name,
              (SELECT COUNT(*) FROM class_members m WHERE m.class_id=c.id AND m.user_id<>c.owner_id) student_count,
              (SELECT COUNT(*) FROM class_quizzes q WHERE q.class_id=c.id) quiz_count,c.owner_id=? owner,member.joined_at
            FROM class_members member JOIN learning_classes c ON c.id=member.class_id JOIN users owner ON owner.id=c.owner_id
            WHERE member.user_id=? ORDER BY c.created_at DESC
            """,(rs,n)->new Classroom(rs.getString("id"),rs.getString("name"),rs.getString("access_code"),rs.getString("owner_id"),rs.getString("owner_name"),rs.getInt("student_count"),rs.getInt("quiz_count"),rs.getInt("owner")!=0,rs.getString("joined_at")),userId,userId,userId);
    }

    public ClassroomDetail detail(String classId,String userId) {
        Classroom classroom=requireClass(classId,userId);
        List<AssignedQuiz> quizzes=jdbc.query("SELECT q.id,q.title,q.category,q.difficulty,(SELECT COUNT(*) FROM questions x WHERE x.quiz_id=q.id) question_count,cq.assigned_at FROM class_quizzes cq JOIN quizzes q ON q.id=cq.quiz_id WHERE cq.class_id=? AND q.published=1 ORDER BY cq.assigned_at DESC",(rs,n)->new AssignedQuiz(rs.getString("id"),rs.getString("title"),rs.getString("category"),rs.getString("difficulty"),rs.getInt("question_count"),rs.getString("assigned_at")),classId);
        return new ClassroomDetail(classroom,quizzes);
    }

    public Dashboard dashboard(String classId,String userId,boolean admin) {
        Classroom classroom=requireClass(classId,userId,admin);
        if(!classroom.owner()&&!admin) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente o professor responsável pode consultar o desempenho da turma");
        List<StudentProgress> students=jdbc.query("SELECT u.id user_id,u.name,u.avatar_data_url,COUNT(a.id) attempts,COALESCE(ROUND(AVG(100.0*a.correct_count/NULLIF(a.total_questions,0))),0) average_percent FROM class_members m JOIN users u ON u.id=m.user_id LEFT JOIN quiz_attempts a ON a.class_id=m.class_id AND a.user_id=m.user_id AND a.finished_at IS NOT NULL WHERE m.class_id=? AND m.user_id<>(SELECT owner_id FROM learning_classes WHERE id=?) GROUP BY u.id,u.name,u.avatar_data_url ORDER BY average_percent DESC,u.name COLLATE NOCASE",(rs,n)->new StudentProgress(rs.getString("user_id"),rs.getString("name"),rs.getString("avatar_data_url"),rs.getInt("attempts"),rs.getInt("average_percent"),0,0,0,List.of()),classId,classId);
        List<StudentProgress> withTrend=new ArrayList<>();
        for(StudentProgress student:students) {
            List<Integer> scores=jdbc.query("SELECT ROUND(100.0*a.correct_count/NULLIF(a.total_questions,0)) score FROM quiz_attempts a WHERE a.class_id=? AND a.user_id=? AND a.finished_at IS NOT NULL ORDER BY a.finished_at",(rs,n)->rs.getInt("score"),classId,student.userId());
            int first=scores.isEmpty()?0:scores.get(0),latest=scores.isEmpty()?0:scores.get(scores.size()-1);
            withTrend.add(new StudentProgress(student.userId(),student.name(),student.avatarDataUrl(),student.attempts(),student.averagePercent(),first,latest,scores.isEmpty()?0:latest-first,scores));
        }
        List<TopicPerformance> topics=jdbc.query("SELECT q.category,COUNT(*) answers,COALESCE(ROUND(100.0*SUM(aa.is_correct)/COUNT(*)),0) accuracy_percent FROM quiz_attempts a JOIN attempt_answers aa ON aa.attempt_id=a.id JOIN quizzes q ON q.id=a.quiz_id WHERE a.class_id=? AND a.finished_at IS NOT NULL GROUP BY q.category ORDER BY accuracy_percent ASC,q.category COLLATE NOCASE",(rs,n)->new TopicPerformance(rs.getString("category"),rs.getInt("answers"),rs.getInt("accuracy_percent")),classId);
        List<DifficultQuestion> difficult=jdbc.query("SELECT aa.question_id,aa.question_text,q.title quiz_title,COUNT(*) answers,SUM(CASE WHEN aa.is_correct=0 THEN 1 ELSE 0 END) error_count,COALESCE(ROUND(100.0*SUM(CASE WHEN aa.is_correct=0 THEN 1 ELSE 0 END)/COUNT(*)),0) error_percent FROM quiz_attempts a JOIN attempt_answers aa ON aa.attempt_id=a.id JOIN quizzes q ON q.id=a.quiz_id WHERE a.class_id=? AND a.finished_at IS NOT NULL GROUP BY aa.question_id,aa.question_text,q.title HAVING COUNT(*)>=1 ORDER BY error_percent DESC,answers DESC LIMIT 12",(rs,n)->new DifficultQuestion(rs.getString("question_id"),rs.getString("question_text"),rs.getString("quiz_title"),rs.getInt("answers"),rs.getInt("error_count"),rs.getInt("error_percent")),classId);
        List<EvolutionPoint> evolution=jdbc.query("SELECT substr(a.finished_at,1,10) day,COUNT(*) attempts,COALESCE(ROUND(AVG(100.0*a.correct_count/NULLIF(a.total_questions,0))),0) average_percent FROM quiz_attempts a WHERE a.class_id=? AND a.finished_at IS NOT NULL GROUP BY substr(a.finished_at,1,10) ORDER BY day",(rs,n)->new EvolutionPoint(rs.getString("day"),rs.getInt("attempts"),rs.getInt("average_percent")),classId);
        List<EngagementStudent> engagement=students.stream().map(student->engagementFor(classId,student)).toList();
        int highAttention=(int)engagement.stream().filter(student->"ALTO".equals(student.attentionLevel())).count();
        int attention=(int)engagement.stream().filter(student->!"BAIXO".equals(student.attentionLevel())).count();
        return new Dashboard(classroom,withTrend,topics,difficult,evolution,engagement,highAttention,attention);
    }

    private EngagementStudent engagementFor(String classId,StudentProgress student) {
        String lastActivity=jdbc.query("SELECT stamp FROM (SELECT a.created_at stamp FROM audit_logs a JOIN class_members m ON m.user_id=a.actor_id AND m.class_id=? WHERE a.actor_id=? AND a.action='AUTH_LOGIN' AND julianday(a.created_at)>=julianday(m.joined_at) UNION ALL SELECT started_at stamp FROM quiz_attempts WHERE class_id=? AND user_id=?) ORDER BY datetime(stamp) DESC LIMIT 1",(rs,n)->rs.getString(1),classId,student.userId(),classId,student.userId()).stream().findFirst().orElse(null);
        Integer membershipDaysValue=jdbc.queryForObject("SELECT COALESCE(CAST(julianday('now')-julianday(joined_at) AS INTEGER),0) FROM class_members WHERE class_id=? AND user_id=?",Integer.class,classId,student.userId());
        int membershipDays=membershipDaysValue==null?0:membershipDaysValue;
        int daysSince=lastActivity==null?membershipDays:jdbc.queryForObject("SELECT COALESCE(CAST(julianday('now')-julianday(?) AS INTEGER),9999)",Integer.class,lastActivity);
        int recentDays=activeDays(classId,student.userId(),0,7);
        int previousDays=activeDays(classId,student.userId(),7,14);
        int recentQuizzes=quizCount(classId,student.userId(),0,7);
        int previousQuizzes=quizCount(classId,student.userId(),7,14);
        Integer abandoned=jdbc.queryForObject("SELECT COUNT(*) FROM quiz_attempts WHERE class_id=? AND user_id=? AND finished_at IS NULL AND julianday('now')-julianday(started_at)>1",Integer.class,classId,student.userId());
        int abandonedCount=abandoned==null?0:abandoned;
        List<String> signals=new ArrayList<>();
        if(daysSince>=7) signals.add(lastActivity==null?"Ainda não há acesso ou atividade registrado para este aluno.":"Sem acesso ou atividade observada nos últimos 7 dias.");
        if(previousDays>0&&recentDays<previousDays) signals.add("Dias ativos diminuíram de "+previousDays+" para "+recentDays+" na comparação entre as duas últimas semanas.");
        if(previousQuizzes>0&&recentQuizzes<previousQuizzes) signals.add("Quizzes concluídos caíram de "+previousQuizzes+" para "+recentQuizzes+" na última semana.");
        if(recentQuizzes==0) signals.add("Nenhum quiz atribuído foi concluído nos últimos 7 dias.");
        if(abandonedCount>0) signals.add(abandonedCount+" avaliação"+(abandonedCount==1?" iniciada":" iniciadas")+" sem envio há mais de 24 horas.");
        int engagement=100;
        if(daysSince>=7) engagement-=daysSince>=14?55:30;
        if(previousDays>0&&recentDays<previousDays) engagement-=Math.min(25,(previousDays-recentDays)*8);
        if(previousQuizzes>0&&recentQuizzes<previousQuizzes) engagement-=Math.min(25,previousQuizzes-recentQuizzes>=2?20:12);
        if(recentQuizzes==0) engagement-=10;
        engagement-=Math.min(35,abandonedCount*12);
        engagement=Math.max(0,engagement);
        boolean high=daysSince>=14||abandonedCount>=3||(previousDays>=3&&recentDays==0&&previousQuizzes>0);
        boolean medium=!high&&(daysSince>=7||abandonedCount>0||(previousDays>0&&recentDays<previousDays)||(previousQuizzes>=2&&recentQuizzes*2<=previousQuizzes));
        String level=high?"ALTO":medium?"MODERADO":"BAIXO";
        return new EngagementStudent(student.userId(),student.name(),student.avatarDataUrl(),lastActivity,daysSince,recentDays,previousDays,recentQuizzes,previousQuizzes,abandonedCount,engagement,level,List.copyOf(signals));
    }

    private int activeDays(String classId,String userId,int fromDays,int toDays) {
        Integer result=jdbc.queryForObject("SELECT COUNT(DISTINCT day) FROM (SELECT date(a.created_at) day FROM audit_logs a WHERE a.actor_id=? AND a.action='AUTH_LOGIN' AND julianday(a.created_at)>=(SELECT julianday(joined_at) FROM class_members WHERE class_id=? AND user_id=?) AND julianday('now')-julianday(a.created_at)>=? AND julianday('now')-julianday(a.created_at)<? UNION SELECT date(started_at) day FROM quiz_attempts WHERE class_id=? AND user_id=? AND julianday('now')-julianday(started_at)>=? AND julianday('now')-julianday(started_at)<?)",Integer.class,userId,classId,userId,fromDays,toDays,classId,userId,fromDays,toDays);
        return result==null?0:result;
    }

    private int quizCount(String classId,String userId,int fromDays,int toDays) {
        Integer result=jdbc.queryForObject("SELECT COUNT(*) FROM quiz_attempts WHERE class_id=? AND user_id=? AND finished_at IS NOT NULL AND julianday('now')-julianday(finished_at)>=? AND julianday('now')-julianday(finished_at)<?",Integer.class,classId,userId,fromDays,toDays);
        return result==null?0:result;
    }

    public void assignQuiz(String classId,String quizId,String userId) {
        Classroom classroom=requireClass(classId,userId);
        if(!classroom.owner()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente o professor responsável pode vincular quizzes");
        Integer available=jdbc.queryForObject("SELECT COUNT(*) FROM quizzes WHERE id=? AND published=1",Integer.class,quizId);
        if(available==null||available==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Quiz publicado não encontrado");
        jdbc.update("INSERT OR IGNORE INTO class_quizzes(class_id,quiz_id) VALUES(?,?)",classId,quizId);
    }

    public void removeQuiz(String classId,String quizId,String userId) {
        Classroom classroom=requireClass(classId,userId);
        if(!classroom.owner()) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Somente o professor responsável pode alterar os quizzes da turma");
        jdbc.update("DELETE FROM class_quizzes WHERE class_id=? AND quiz_id=?",classId,quizId);
    }

    public void authorizeAssignedQuiz(String classId,String quizId,String userId) {
        Integer assigned=jdbc.queryForObject("SELECT COUNT(*) FROM class_quizzes cq JOIN class_members cm ON cm.class_id=cq.class_id WHERE cq.class_id=? AND cq.quiz_id=? AND cm.user_id=?",Integer.class,classId,quizId,userId);
        if(assigned==null||assigned==0) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Entre na turma e use um quiz atribuído a ela");
    }

    private Classroom requireClass(String id,String userId) { return requireClass(id,userId,false); }
    private Classroom requireClass(String id,String userId,boolean admin) {
        List<Classroom> rows=jdbc.query("SELECT c.id,c.name,CASE WHEN c.owner_id=? THEN c.access_code ELSE '' END access_code,c.owner_id,owner.name owner_name,(SELECT COUNT(*) FROM class_members m WHERE m.class_id=c.id AND m.user_id<>c.owner_id) student_count,(SELECT COUNT(*) FROM class_quizzes q WHERE q.class_id=c.id) quiz_count,c.owner_id=? owner,COALESCE(member.joined_at,'') joined_at FROM learning_classes c JOIN users owner ON owner.id=c.owner_id LEFT JOIN class_members member ON member.class_id=c.id AND member.user_id=? WHERE c.id=? AND (member.user_id IS NOT NULL OR c.owner_id=? OR ?=1)",(rs,n)->new Classroom(rs.getString("id"),rs.getString("name"),rs.getString("access_code"),rs.getString("owner_id"),rs.getString("owner_name"),rs.getInt("student_count"),rs.getInt("quiz_count"),rs.getInt("owner")!=0,rs.getString("joined_at")),userId,userId,userId,id,userId,admin?1:0);
        if(rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Turma não encontrada");
        return rows.get(0);
    }
}
