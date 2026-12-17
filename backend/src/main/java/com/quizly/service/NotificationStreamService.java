package com.quizly.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class NotificationStreamService {
    private final ConcurrentHashMap<String,Set<SseEmitter>> subscribers=new ConcurrentHashMap<>();

    public SseEmitter subscribe(String userId) {
        SseEmitter emitter=new SseEmitter(0L);
        Set<SseEmitter> userSubscribers=subscribers.computeIfAbsent(userId,ignored->ConcurrentHashMap.newKeySet());
        userSubscribers.add(emitter);
        Runnable cleanup=()->remove(userId,emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ignored->cleanup.run());
        try { emitter.send(SseEmitter.event().name("ready").data("connected")); }
        catch(IOException exception) { cleanup.run();emitter.completeWithError(exception); }
        return emitter;
    }

    public void publish(String eventType,String notificationId) {
        subscribers.forEach((userId,emitters)->emitters.forEach(emitter->send(userId,emitter,eventType,notificationId)));
    }

    @Scheduled(fixedDelay=20000)
    public void heartbeat() {
        subscribers.forEach((userId,emitters)->emitters.forEach(emitter->send(userId,emitter,"ping","")));
    }

    private void send(String userId,SseEmitter emitter,String eventType,String data) {
        try { emitter.send(SseEmitter.event().name(eventType).data(data)); }
        catch(IOException|IllegalStateException exception) { remove(userId,emitter);emitter.completeWithError(exception); }
    }

    private void remove(String userId,SseEmitter emitter) {
        Set<SseEmitter> emitters=subscribers.get(userId);
        if(emitters!=null) { emitters.remove(emitter);if(emitters.isEmpty())subscribers.remove(userId,emitters); }
    }
}
