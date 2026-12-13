package com.quizly.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Repository
public class QuizRepository {
    public record OptionData(String id,String text,boolean correct) {}
    public record QuestionData(String id,String text,String explanation,List<OptionData> options) {}
    public record QuizData(String id,String title,String description,String category,String difficulty,int time,String color,String tag,String coverDataUrl,String approvalStatus,List<QuestionData> questions) {}
    public record QuizCard(String id,String title,String description,String category,String difficulty,int time,int questionCount,String color,String tag,String coverDataUrl,String authorId,String authorName,String approvalStatus) {}
    public record OptionInput(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=200) String text,@jakarta.validation.constraints.NotNull Boolean correct) {}
    public record QuestionInput(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=500) String text,@jakarta.validation.constraints.Size(max=2000) String explanation,@jakarta.validation.constraints.NotEmpty @jakarta.validation.constraints.Size(min=2,max=5) List<@jakarta.validation.Valid OptionInput> options) {}
    public record QuizInput(@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=120) String title,@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=1000) String description,@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Size(max=60) String category,@jakarta.validation.constraints.NotBlank @jakarta.validation.constraints.Pattern(regexp="Fácil|Médio|Difícil") String difficulty,@jakarta.validation.constraints.Min(5) @jakarta.validation.constraints.Max(180) int time,@jakarta.validation.constraints.Size(max=700000) String coverDataUrl,@jakarta.validation.constraints.NotEmpty @jakarta.validation.constraints.Size(min=1,max=50) List<@jakarta.validation.Valid QuestionInput> questions) {}
    private record QuizHeader(String id,String title,String description,String category,String difficulty,int time,String color,String tag,String coverDataUrl,String approvalStatus) {}

    private final JdbcTemplate jdbc;
    public QuizRepository(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    public List<String> categories() { return jdbc.query("SELECT name FROM quiz_categories WHERE active=1 ORDER BY name",(rs,n)->rs.getString(1)); }

    public List<QuizCard> list(String category,String difficulty,String search) {
        StringBuilder sql=new StringBuilder("SELECT q.id,q.title,q.description,q.category,q.difficulty,q.time_per_question,q.color,q.tag,q.cover_data_url,q.author_id,COALESCE(u.name,'TryhardQuiz') author_name,q.approval_status,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id WHERE q.published=1");
        List<Object> args=new ArrayList<>();
        if(category!=null&&!category.isBlank()){sql.append(" AND lower(q.category)=lower(?)");args.add(category);}
        if(difficulty!=null&&!difficulty.isBlank()){sql.append(" AND lower(q.difficulty)=lower(?)");args.add(difficulty);}
        if(search!=null&&!search.isBlank()){sql.append(" AND (lower(q.title) LIKE lower(?) OR lower(q.description) LIKE lower(?))");args.add("%"+search+"%");args.add("%"+search+"%");}
        sql.append(" ORDER BY q.created_at DESC,q.title");
        return jdbc.query(sql.toString(),this::quizCard,args.toArray());
    }

    public QuizData find(String id) {
        var quizzes=jdbc.query("SELECT id,title,description,category,difficulty,time_per_question,color,tag,cover_data_url,approval_status FROM quizzes WHERE id=? AND published=1",(rs,n)->quizHeader(rs),id);
        return quizzes.isEmpty()?null:toQuiz(quizzes.get(0));
    }

    public QuizData findForAdmin(String id) {
        var result=jdbc.query("SELECT id,title,description,category,difficulty,time_per_question,color,tag,cover_data_url,approval_status FROM quizzes WHERE id=?",(rs,n)->quizHeader(rs),id);
        return result.isEmpty()?null:toQuiz(result.get(0));
    }

    private QuizHeader quizHeader(java.sql.ResultSet rs) throws java.sql.SQLException { return new QuizHeader(rs.getString("id"),rs.getString("title"),rs.getString("description"),rs.getString("category"),rs.getString("difficulty"),rs.getInt("time_per_question"),rs.getString("color"),rs.getString("tag"),rs.getString("cover_data_url"),rs.getString("approval_status")); }
    private QuizCard quizCard(java.sql.ResultSet rs,int row) throws java.sql.SQLException { return new QuizCard(rs.getString("id"),rs.getString("title"),rs.getString("description"),rs.getString("category"),rs.getString("difficulty"),rs.getInt("time_per_question"),rs.getInt("question_count"),rs.getString("color"),rs.getString("tag"),rs.getString("cover_data_url"),rs.getString("author_id"),rs.getString("author_name"),rs.getString("approval_status")); }
    private QuizData toQuiz(QuizHeader q) { return new QuizData(q.id(),q.title(),q.description(),q.category(),q.difficulty(),q.time(),q.color(),q.tag(),q.coverDataUrl(),q.approvalStatus(),questions(q.id())); }

    public List<QuizCard> listAll() {
        return jdbc.query("SELECT q.id,q.title,q.description,q.category,q.difficulty,q.time_per_question,q.color,q.tag,q.cover_data_url,q.author_id,COALESCE(u.name,'TryhardQuiz') author_name,q.approval_status,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id WHERE q.published=1 ORDER BY q.created_at DESC,q.title",this::quizCard);
    }

    public List<QuizCard> listMine(String userId) {
        return jdbc.query("SELECT q.id,q.title,q.description,q.category,q.difficulty,q.time_per_question,q.color,q.tag,q.cover_data_url,q.author_id,COALESCE(u.name,'TryhardQuiz') author_name,q.approval_status,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id WHERE q.author_id=? AND q.published=1 ORDER BY q.created_at DESC,q.title",this::quizCard,userId);
    }

    public List<QuizCard> listMineForStudio(String userId) {
        return jdbc.query("SELECT q.id,q.title,q.description,q.category,q.difficulty,q.time_per_question,q.color,q.tag,q.cover_data_url,q.author_id,COALESCE(u.name,'TryhardQuiz') author_name,q.approval_status,(SELECT COUNT(*) FROM questions p WHERE p.quiz_id=q.id) question_count FROM quizzes q LEFT JOIN users u ON u.id=q.author_id WHERE q.author_id=? AND (q.published=1 OR q.approval_status IN ('PENDING','REJECTED')) ORDER BY q.created_at DESC,q.title",this::quizCard,userId);
    }

    public QuizData findOwned(String id,String userId) {
        var result=jdbc.query("SELECT id,title,description,category,difficulty,time_per_question,color,tag,cover_data_url,approval_status FROM quizzes WHERE id=? AND author_id=? AND (published=1 OR approval_status IN ('PENDING','REJECTED'))",(rs,n)->quizHeader(rs),id,userId);
        return result.isEmpty()?null:toQuiz(result.get(0));
    }

    private List<QuestionData> questions(String quizId) {
        List<QuestionData> result=new ArrayList<>();
        var questions=jdbc.query("SELECT id,text,explanation FROM questions WHERE quiz_id=? ORDER BY order_index",(rs,n)->new String[]{rs.getString("id"),rs.getString("text"),rs.getString("explanation")},quizId);
        for(String[] q:questions) {
            List<OptionData> options=jdbc.query("SELECT id,text,is_correct FROM options WHERE question_id=? ORDER BY order_index",(rs,n)->new OptionData(rs.getString("id"),rs.getString("text"),rs.getInt("is_correct")!=0),q[0]);
            result.add(new QuestionData(q[0],q[1],q[2],options));
        }
        return result;
    }

    @Transactional public String create(QuizInput input) { return create(input,null); }
    @Transactional public String create(QuizInput input,String authorId) { return create(input,authorId,true); }
    @Transactional public String create(QuizInput input,String authorId,boolean communitySubmission) { validateCategory(input.category(),false); String id=UUID.randomUUID().toString(); String status=authorId!=null&&communitySubmission&&approvalRequired()?"PENDING":"APPROVED"; save(id,input,authorId,status); return id; }

    @Transactional public boolean update(String id,QuizInput input) { return update(id,input,null); }

    @Transactional public boolean update(String id,QuizInput input,String ownerId) {
        validateCover(input.coverDataUrl());
        validateCategory(input.category(),true);
        String resubmissionStatus=approvalRequired()?"PENDING":"APPROVED";
        int resubmissionPublished=resubmissionStatus.equals("APPROVED")?1:0;
        int changed=ownerId==null
            ?jdbc.update("UPDATE quizzes SET title=?,description=?,category=?,difficulty=?,time_per_question=?,color='lavender',tag='CRIADO PELA COMUNIDADE',cover_data_url=? WHERE id=? AND published=1",input.title().trim(),input.description().trim(),input.category().trim(),input.difficulty(),input.time(),input.coverDataUrl(),id)
            :jdbc.update("UPDATE quizzes SET title=?,description=?,category=?,difficulty=?,time_per_question=?,color='lavender',tag='CRIADO PELA COMUNIDADE',cover_data_url=?,approval_status=CASE WHEN approval_status='REJECTED' THEN ? ELSE approval_status END,published=CASE WHEN approval_status='REJECTED' THEN ? ELSE published END WHERE id=? AND author_id=? AND (published=1 OR approval_status IN ('PENDING','REJECTED'))",input.title().trim(),input.description().trim(),input.category().trim(),input.difficulty(),input.time(),input.coverDataUrl(),resubmissionStatus,resubmissionPublished,id,ownerId);
        if(changed==0)return false;
        jdbc.update("DELETE FROM options WHERE question_id IN (SELECT id FROM questions WHERE quiz_id=?)",id);
        jdbc.update("DELETE FROM questions WHERE quiz_id=?",id);
        insertQuestions(id,input); return true;
    }

    @Transactional public void save(String id,QuizInput input,String authorId,String approvalStatus) {
        validateCover(input.coverDataUrl());
        jdbc.update("INSERT INTO quizzes(id,title,description,category,difficulty,time_per_question,color,tag,published,author_id,cover_data_url,approval_status) VALUES(?,?,?,?,?,?,?,'CRIADO PELA COMUNIDADE',?,?,?,?)",id,input.title().trim(),input.description().trim(),input.category().trim(),input.difficulty(),input.time(),"lavender",approvalStatus.equals("APPROVED")?1:0,authorId,input.coverDataUrl(),approvalStatus);
        insertQuestions(id,input);
    }

    public String approvalStatus(String quizId) { return jdbc.query("SELECT approval_status FROM quizzes WHERE id=?",rs->rs.next()?rs.getString(1):null,quizId); }
    public boolean approvalRequired() { return jdbc.query("SELECT `value` FROM app_metadata WHERE `key`='community_quiz_approval_required'",rs->rs.next()&&"true".equalsIgnoreCase(rs.getString(1))); }
    @Transactional public boolean reviewApproval(String quizId,boolean approve) {
        return jdbc.update("UPDATE quizzes SET approval_status=?,published=? WHERE id=? AND approval_status='PENDING'",approve?"APPROVED":"REJECTED",approve?1:0,quizId)>0;
    }

    private void validateCover(String dataUrl) {
        if(dataUrl==null||dataUrl.isBlank()) return;
        String prefix="data:image/jpeg;base64,";
        if(!dataUrl.startsWith(prefix)||dataUrl.length()>700000) throw new IllegalArgumentException("A capa deve ser uma imagem JPEG válida de até 512 KB");
        try {
            byte[] bytes=Base64.getDecoder().decode(dataUrl.substring(prefix.length()));
            if(bytes.length<3||bytes.length>512*1024||(bytes[0]&255)!=255||(bytes[1]&255)!=216||(bytes[2]&255)!=255) throw new IllegalArgumentException("A capa deve ser uma imagem JPEG válida de até 512 KB");
        } catch(IllegalArgumentException exception) { throw new IllegalArgumentException("A capa deve ser uma imagem JPEG válida de até 512 KB"); }
    }

    private void validateCategory(String raw,boolean allowInactive) {
        String category=raw==null?"":raw.trim();
        Integer count=allowInactive
            ?jdbc.queryForObject("SELECT COUNT(*) FROM quiz_categories WHERE lower(name)=lower(?)",Integer.class,category)
            :jdbc.queryForObject("SELECT COUNT(*) FROM quiz_categories WHERE lower(name)=lower(?) AND active=1",Integer.class,category);
        if(count==null||count==0) throw new IllegalArgumentException("Selecione uma categoria cadastrada e ativa.");
    }

    private void insertQuestions(String quizId,QuizInput input) {
        for(int qi=0;qi<input.questions().size();qi++) {
            QuestionInput question=input.questions().get(qi);
            if(question.options().stream().filter(OptionInput::correct).count()!=1) throw new IllegalArgumentException("Cada pergunta precisa ter exatamente uma resposta correta");
            String questionId=UUID.randomUUID().toString();
            jdbc.update("INSERT INTO questions(id,quiz_id,text,explanation,order_index) VALUES(?,?,?,?,?)",questionId,quizId,question.text().trim(),question.explanation()==null?"":question.explanation().trim(),qi);
            for(int oi=0;oi<question.options().size();oi++) { OptionInput option=question.options().get(oi); jdbc.update("INSERT INTO options(id,question_id,text,is_correct,order_index) VALUES(?,?,?,?,?)",UUID.randomUUID().toString(),questionId,option.text().trim(),option.correct()?1:0,oi); }
        }
    }

    @Transactional public boolean delete(String id) {
        return jdbc.update("UPDATE quizzes SET published=0 WHERE id=? AND published=1",id)>0;
    }

    @Transactional public boolean deleteOwned(String id,String userId) {
        return jdbc.update("UPDATE quizzes SET published=0,approval_status='REJECTED' WHERE id=? AND author_id=? AND (published=1 OR approval_status IN ('PENDING','REJECTED'))",id,userId)>0;
    }

    public List<String> favoriteIds(String userId) {
        return jdbc.query("SELECT f.quiz_id FROM user_favorites f JOIN quizzes q ON q.id=f.quiz_id WHERE f.user_id=? AND q.published=1 ORDER BY f.created_at DESC",(rs,n)->rs.getString(1),userId);
    }

    public void addFavorite(String userId,String quizId) {
        if(jdbc.queryForObject("SELECT COUNT(*) FROM quizzes WHERE id=? AND published=1",Integer.class,quizId)==0) throw new IllegalArgumentException("Quiz não encontrado");
        jdbc.update("INSERT IGNORE INTO user_favorites(user_id,quiz_id) VALUES(?,?)",userId,quizId);
    }

    public void removeFavorite(String userId,String quizId) { jdbc.update("DELETE FROM user_favorites WHERE user_id=? AND quiz_id=?",userId,quizId); }
}


