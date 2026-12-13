package com.quizly.service;

import com.quizly.repository.ReelRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;

@Service
public class ReelService {
    public record SessionView(String id,String status,String mode,String startedAt,String finishedAt,int totalQuestions,int correctCount,int incorrectCount,int currentCombo,int bestCombo,int totalExperience,int livesRemaining,int difficultyStage,int questionLimit,int minimumScore,String gameOutcome,List<String> categories) {}
    public record OptionView(String id,String text) {}
    public record QuestionView(String questionId,String quizId,String quizTitle,String category,String difficulty,int time,String text,List<OptionView> options) {}
    public record NextResult(SessionView session,QuestionView question,String weakCategory) {
        public NextResult(SessionView session,QuestionView question) {
            this(session,question,null);
        }
    }
    public record AnswerResult(SessionView session,boolean correct,String selectedAnswer,String correctAnswer,String explanation,int experienceGained) {}

    private final ReelRepository reels;
    private final ExperienceService experience;
    private final JdbcTemplate jdbc;

    public ReelService(ReelRepository reels,ExperienceService experience,JdbcTemplate jdbc) {
        this.reels=reels;
        this.experience=experience;
        this.jdbc=jdbc;
    }

    @Transactional
    public SessionView start(String userId,List<String> requestedCategories) {
        return start(userId,requestedCategories,"REEL");
    }

    @Transactional
    public SessionView start(String userId,List<String> requestedCategories,String mode) {
        boolean survival="SURVIVAL".equals(mode),boss="BOSS20".equals(mode);
        if(requestedCategories==null||requestedCategories.isEmpty()||requestedCategories.size()>100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Selecione categorias válidas para iniciar a sessão");
        if(!"REEL".equals(mode)&&!"TRYHARD".equals(mode)&&!survival&&!boss) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Modo de jogo inválido");
        LinkedHashSet<String> categories=new LinkedHashSet<>();
        for(String category:requestedCategories) {
            if(category==null||category.isBlank()||category.length()>60) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Categoria inválida");
            categories.add(category.trim());
        }
        Map<String,String> available=new LinkedHashMap<>();
        jdbc.queryForList("SELECT DISTINCT category FROM quizzes WHERE published=1 ORDER BY category",String.class)
            .stream().filter(category->category!=null&&!category.isBlank())
            .forEach(category->available.putIfAbsent(normalizeCategory(category),category.trim()));
        if(survival||boss) {
            categories.clear();
            categories.addAll(available.values());
        } else {
            if(categories.size()>10) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Escolha até 10 categorias para o modo Reel");
            LinkedHashSet<String> canonicalCategories=new LinkedHashSet<>();
            for(String category:categories) {
                String canonical=available.get(normalizeCategory(category));
                if(canonical==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Uma ou mais categorias não estão disponíveis");
                canonicalCategories.add(canonical);
            }
            categories=canonicalCategories;
        }
        if(categories.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Não há categorias com quizzes publicados");
        String sessionId=reels.newId();
        reels.createSession(sessionId,userId,List.copyOf(categories),mode);
        return view(requireSession(sessionId,userId));
    }

    private String normalizeCategory(String category) {
        return category.trim().toLowerCase(Locale.ROOT);
    }

    @Transactional
    public NextResult next(String sessionId,String userId) {
        var session=requireSession(sessionId,userId);
        if(!"OPEN".equals(session.status())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta sessão Reel já foi encerrada");
        if(session.currentQuestionId()!=null) throw new ResponseStatusException(HttpStatus.CONFLICT,"Responda à pergunta atual antes de carregar outra");
        boolean tryhard="TRYHARD".equals(session.mode());
        int survivalStage=Math.min(2,session.totalQuestions()/5);
        java.util.Map<String,Integer> pressure=tryhard?reels.adaptiveCategoryPressure(sessionId):java.util.Map.of();
        String weakCategory=tryhard||"SURVIVAL".equals(session.mode())||"BOSS20".equals(session.mode())?null:reels.findWeakCategory(sessionId);
        ReelRepository.Question question=null;
        if("SURVIVAL".equals(session.mode())||"BOSS20".equals(session.mode())) {
            question=reels.findNextQuestion(sessionId,session.lastQuestionId(),true,null,session.mode(),survivalStage);
            if(question==null) question=reels.findNextQuestion(sessionId,session.lastQuestionId(),false,null,session.mode(),survivalStage);
            if(question==null) question=reels.findNextQuestion(sessionId,null,false,null,session.mode(),survivalStage);
        } else if(tryhard) {
            for(String category:weightedCategories(session.categories(),pressure)) {
                question=reels.findNextQuestion(sessionId,session.lastQuestionId(),true,category);
                if(question!=null) break;
            }
            if(question==null) for(String category:weightedCategories(session.categories(),pressure)) {
                question=reels.findNextQuestion(sessionId,session.lastQuestionId(),false,category);
                if(question!=null) break;
            }
            if(question!=null&&pressure.getOrDefault(question.category(),0)>0) weakCategory=question.category();
        } else if(weakCategory!=null) {
            question=reels.findNextQuestion(sessionId,session.lastQuestionId(),true,weakCategory);
            if(question==null) question=reels.findNextQuestion(sessionId,session.lastQuestionId(),false,weakCategory);
        }
        if(!"SURVIVAL".equals(session.mode())&&!"BOSS20".equals(session.mode())) {
            if(question==null) question=reels.findNextQuestion(sessionId,session.lastQuestionId(),true);
            if(question==null) question=reels.findNextQuestion(sessionId,session.lastQuestionId(),false);
            if(question==null) question=reels.findNextQuestion(sessionId,null,false);
        }
        if(question==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Não há perguntas nessas categorias no momento");
        if(!reels.setCurrentQuestion(sessionId,userId,question.questionId())) throw new ResponseStatusException(HttpStatus.CONFLICT,"A sessão recebeu outra pergunta. Atualize e continue.");
        String activeWeakCategory=(weakCategory!=null&&weakCategory.equals(question.category()))?weakCategory:null;
        return new NextResult(view(requireSession(sessionId,userId)),questionView(question),activeWeakCategory);
    }

    @Transactional
    public AnswerResult answer(String sessionId,String userId,String questionId,String selectedOptionId,int timeTaken) {
        var session=requireSession(sessionId,userId);
        if(!"OPEN".equals(session.status())||session.currentQuestionId()==null||!session.currentQuestionId().equals(questionId)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Esta não é a pergunta atual desta sessão");
        var answer=reels.answerMaterial(questionId,selectedOptionId);
        if(answer==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Pergunta não encontrada");
        if(selectedOptionId!=null&&answer.selectedAnswer()==null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Alternativa inválida para esta pergunta");
        if(timeTaken<0||timeTaken>answer.time()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Tempo de resposta inválido");
        boolean correct=selectedOptionId!=null&&answer.correct();
        int combo=correct?session.currentCombo()+1:0;
        int points=correct?3+Math.min(10,(combo/5)*2):1;
        String answerId=reels.newId();
        reels.saveAnswer(answerId,sessionId,userId,answer,selectedOptionId,correct,combo,points,timeTaken);
        experience.awardForReelAnswer(userId,sessionId,answerId,points);
        ReelRepository.Session updated=requireSession(sessionId,userId);
        boolean survivalEliminated="SURVIVAL".equals(updated.mode())&&updated.incorrectCount()>=3;
        boolean bossComplete="BOSS20".equals(updated.mode())&&updated.totalQuestions()>=20;
        if(survivalEliminated||bossComplete) reels.finish(sessionId,userId);
        return new AnswerResult(view(requireSession(sessionId,userId)),correct,answer.selectedAnswer(),answer.correctAnswer(),answer.explanation(),points);
    }

    @Transactional
    public SessionView finish(String sessionId,String userId) {
        var session=requireSession(sessionId,userId);
        if("OPEN".equals(session.status())) reels.finish(sessionId,userId);
        return view(requireSession(sessionId,userId));
    }

    private ReelRepository.Session requireSession(String sessionId,String userId) {
        var session=reels.findSession(sessionId,userId);
        if(session==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Sessão Reel não encontrada");
        return session;
    }

    private SessionView view(ReelRepository.Session session) {
        int livesRemaining="SURVIVAL".equals(session.mode())?Math.max(0,3-session.incorrectCount()):0;
        int difficultyStage="SURVIVAL".equals(session.mode())?Math.min(3,session.totalQuestions()/5+1):0;
        int questionLimit="BOSS20".equals(session.mode())?20:0;
        int minimumScore="BOSS20".equals(session.mode())?16:0;
        String outcome="";
        if("SURVIVAL".equals(session.mode())&&"FINISHED".equals(session.status())) outcome=session.incorrectCount()>=3?"ELIMINATED":"ENDED";
        if("BOSS20".equals(session.mode())&&"FINISHED".equals(session.status())) outcome=session.totalQuestions()<20?"INCOMPLETE":session.correctCount()>=16?"VICTORY":"DEFEAT";
        return new SessionView(session.id(),session.status(),session.mode(),session.startedAt(),session.finishedAt(),session.totalQuestions(),session.correctCount(),session.incorrectCount(),session.currentCombo(),session.bestCombo(),session.totalExperience(),livesRemaining,difficultyStage,questionLimit,minimumScore,outcome,session.categories());
    }

    private List<String> weightedCategories(List<String> categories,java.util.Map<String,Integer> pressure) {
        java.util.List<String> remaining=new java.util.ArrayList<>(categories);
        java.util.List<String> ordered=new java.util.ArrayList<>();
        java.util.concurrent.ThreadLocalRandom random=java.util.concurrent.ThreadLocalRandom.current();
        while(!remaining.isEmpty()) {
            int total=remaining.stream().mapToInt(category->1+pressure.getOrDefault(category,0)).sum();
            int pick=random.nextInt(total);
            String selected=remaining.get(0);
            for(String category:remaining) {
                pick-=1+pressure.getOrDefault(category,0);
                if(pick<0) { selected=category; break; }
            }
            ordered.add(selected);
            remaining.remove(selected);
        }
        return ordered;
    }

    private QuestionView questionView(ReelRepository.Question question) {
        return new QuestionView(question.questionId(),question.quizId(),question.quizTitle(),question.category(),question.difficulty(),question.time(),question.text(),question.options().stream().map(option->new OptionView(option.id(),option.text())).toList());
    }
}
