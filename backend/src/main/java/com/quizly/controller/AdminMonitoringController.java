package com.quizly.controller;

import com.quizly.service.ActiveSessionTracker;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.boot.actuate.health.HealthEndpoint;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.management.ManagementFactory;
import java.time.Instant;

@RestController
@RequestMapping("/api/admin/monitoring")
public class AdminMonitoringController {
    public record MonitoringSnapshot(String status, boolean available, long uptimeSeconds,
                                     long requestCount, long httpErrors, double averageResponseMs,
                                     double errorRatePercent, long backendExceptions,
                                     long heapUsedBytes, long heapMaxBytes, int activeSessions,
                                     String activeSessionWindow, String sampledAt) {}

    private final MeterRegistry metrics;
    private final HealthEndpoint health;
    private final ActiveSessionTracker sessions;

    public AdminMonitoringController(MeterRegistry metrics, HealthEndpoint health, ActiveSessionTracker sessions) {
        this.metrics=metrics;
        this.health=health;
        this.sessions=sessions;
    }

    @GetMapping
    public MonitoringSnapshot snapshot() {
        long requestCount=0, errorCount=0, totalResponseNanos=0;
        var timers=metrics.find("http.server.requests").timers();
        for(Timer timer:timers) {
            long count=timer.count();
            requestCount+=count;
            totalResponseNanos+=timer.totalTime(java.util.concurrent.TimeUnit.NANOSECONDS);
            String status=timer.getId().getTag("status");
            if(status!=null && (status.startsWith("4")||status.startsWith("5"))) errorCount+=count;
        }
        double averageResponseMs=requestCount==0?0:totalResponseNanos/1_000_000.0/requestCount;
        double errorRatePercent=requestCount==0?0:errorCount*100.0/requestCount;
        long exceptions=Math.round(metrics.find("backend.exceptions").counters().stream().mapToDouble(Counter::count).sum());
        long heapUsed=metrics.find("jvm.memory.used").tag("area","heap").gauges().stream().mapToLong(gauge->(long)Math.max(0,gauge.value())).sum();
        long heapMax=metrics.find("jvm.memory.max").tag("area","heap").gauges().stream().mapToLong(gauge->(long)Math.max(0,gauge.value())).sum();
        String status=health.health().getStatus().getCode();
        long uptimeMillis=ManagementFactory.getRuntimeMXBean().getUptime();
        return new MonitoringSnapshot(status,"UP".equals(status),uptimeMillis/1000,requestCount,errorCount,
            Math.round(averageResponseMs*100.0)/100.0,Math.round(errorRatePercent*100.0)/100.0,exceptions,
            heapUsed,heapMax,sessions.activeUsers(),"5 minutos",Instant.now().toString());
    }
}
