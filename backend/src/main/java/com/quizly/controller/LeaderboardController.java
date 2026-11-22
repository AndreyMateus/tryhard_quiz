package com.quizly.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import com.quizly.service.LeaderboardService;

@RestController
@RequestMapping("/api/leaderboard")
@Tag(name = "Ranking público", description = "Melhores combos alcançados por jogadores no modo Reel.")
public class LeaderboardController {
    private final LeaderboardService leaderboard;
    public LeaderboardController(LeaderboardService leaderboard) { this.leaderboard=leaderboard; }

    @GetMapping("/seasons")
    @Operation(summary = "Listar a temporada atual e o histórico permanente do Top 100")
    public List<LeaderboardService.Season> seasons() { return leaderboard.seasons(); }

    @GetMapping("/combos")
    @Operation(summary = "Top 100 de combos", description = "Retorna até 100 contas com o maior combo já registrado no modo Reel, incluindo foto de perfil pública. E-mail e dados privados não são expostos.")
    public List<LeaderboardService.RankedPlayer> combos(@RequestParam(required=false) String seasonId) { return leaderboard.seasonTop(seasonId); }
}
