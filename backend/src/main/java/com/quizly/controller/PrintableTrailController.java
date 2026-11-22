package com.quizly.controller;

import com.quizly.repository.QuizRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@RestController
@RequestMapping("/api/teacher/trails")
public class PrintableTrailController {
    public record PrintRequest(@NotEmpty @Size(min=1,max=20) List<@NotBlank @Size(max=80) String> quizIds,@Size(max=80) String className,boolean includeAnswerKey) {}
    public record PrintableQuestion(int number,String text,List<String> options) {}
    public record PrintableQuiz(String id,String title,String category,String difficulty,List<PrintableQuestion> questions) {}
    public record AnswerKeyItem(int number,String letter,String quizTitle) {}
    public record PrintableTrail(String className,boolean includesAnswerKey,int totalQuestions,List<PrintableQuiz> quizzes,List<AnswerKeyItem> answerKey) {}

    private static final List<String> LETTERS=List.of("A","B","C","D","E","F");
    private final QuizRepository quizzes;

    public PrintableTrailController(QuizRepository quizzes) { this.quizzes=quizzes; }

    @PostMapping("/print-preview")
    public PrintableTrail preview(@Valid @RequestBody PrintRequest request) {
        if(request.quizIds().stream().distinct().count()!=request.quizIds().size()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Remova quizzes repetidos da trilha");
        List<PrintableQuiz> trail=new ArrayList<>();
        List<AnswerKeyItem> answerKey=new ArrayList<>();
        int questionNumber=0;
        for(String quizId:request.quizIds()) {
            QuizRepository.QuizData quiz=quizzes.find(quizId);
            if(quiz==null) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Um dos quizzes não está mais publicado");
            List<PrintableQuestion> questions=new ArrayList<>();
            for(QuizRepository.QuestionData question:quiz.questions()) {
                questionNumber++;
                if(question.options().size()>LETTERS.size()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Este quiz tem mais alternativas do que a folha de impressão suporta");
                questions.add(new PrintableQuestion(questionNumber,question.text(),question.options().stream().map(QuizRepository.OptionData::text).toList()));
                if(request.includeAnswerKey()) {
                    int correct=0;
                    for(int index=0;index<question.options().size();index++) if(question.options().get(index).correct()) correct=index;
                    answerKey.add(new AnswerKeyItem(questionNumber,LETTERS.get(correct),quiz.title()));
                }
            }
            trail.add(new PrintableQuiz(quiz.id(),quiz.title(),quiz.category(),quiz.difficulty(),questions));
        }
        return new PrintableTrail(request.className()==null?"":request.className().trim(),request.includeAnswerKey(),questionNumber,List.copyOf(trail),List.copyOf(answerKey));
    }
}
