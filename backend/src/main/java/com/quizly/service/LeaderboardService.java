package com.quizly.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

@Service
public class LeaderboardService {
    public record RankedPlayer(int rank,String userId,String playerName,String avatarDataUrl,int bestCombo,int reelSessions,String lastPlayedAt,String equippedBorder,String equippedFont) {}
    public record Season(String id,int seasonNumber,String startAt,String endAt,boolean active,int playerCount) {}
    public record ArchivedSeason(String id,int seasonNumber,String startAt,String endAt,int playerCount) {}
    public record ResetResult(int archivedSeasonNumber,int nextSeasonNumber,String seasonId) {}
    private record Player(String userId,String playerName,String avatarDataUrl,int bestCombo,int reelSessions,String lastPlayedAt,String equippedBorder,String equippedFont) {}

    private final JdbcTemplate jdbc;
    public LeaderboardService(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    public List<Season> seasons() {
        List<ArchivedSeason> archived=jdbc.query("SELECT id,season_number,start_at,end_at,player_count FROM leaderboard_seasons ORDER BY season_number DESC",(rs,n)->new ArchivedSeason(rs.getString("id"),rs.getInt("season_number"),rs.getString("start_at"),rs.getString("end_at"),rs.getInt("player_count")));
        int latest=archived.stream().mapToInt(ArchivedSeason::seasonNumber).max().orElse(0);
        String startAt=currentStartAt();
        List<Season> result=new ArrayList<>();
        result.add(new Season("CURRENT",latest+1,startAt,null,true,currentPlayers().size()));
        for(ArchivedSeason season:archived) result.add(new Season(season.id(),season.seasonNumber(),season.startAt(),season.endAt(),false,season.playerCount()));
        return result;
    }

    public List<RankedPlayer> currentTop() { return rank(currentPlayers()); }

    public List<RankedPlayer> seasonTop(String seasonId) {
        if(seasonId==null||seasonId.isBlank()||"CURRENT".equalsIgnoreCase(seasonId)) return currentTop();
        List<String> exists=jdbc.query("SELECT id FROM leaderboard_seasons WHERE id=?",(rs,n)->rs.getString(1),seasonId);
        if(exists.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Temporada não encontrada");
        return jdbc.query("SELECT rank,user_id,player_name,avatar_data_url,best_combo,reel_sessions,last_played_at,equipped_border,equipped_font FROM leaderboard_season_players WHERE season_id=? ORDER BY rank",(rs,n)->new RankedPlayer(rs.getInt("rank"),rs.getString("user_id"),rs.getString("player_name"),rs.getString("avatar_data_url"),rs.getInt("best_combo"),rs.getInt("reel_sessions"),rs.getString("last_played_at"),rs.getString("equipped_border"),rs.getString("equipped_font")),seasonId);
    }

    @Transactional
    public ResetResult archiveCurrentAndStartNext() {
        String startAt=currentStartAt();
        String endAt=jdbc.queryForObject("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')",String.class);
        Integer previous=jdbc.queryForObject("SELECT COALESCE(MAX(season_number),0) FROM leaderboard_seasons",Integer.class);
        int number=(previous==null?0:previous)+1;
        String seasonId=UUID.randomUUID().toString();
        List<Player> players=playersBetween(startAt,endAt);
        jdbc.update("INSERT INTO leaderboard_seasons(id,season_number,start_at,end_at,player_count) VALUES(?,?,?,?,?)",seasonId,number,startAt,endAt,players.size());
        for(int index=0;index<players.size();index++) {
            Player player=players.get(index);
            jdbc.update("INSERT INTO leaderboard_season_players(season_id,rank,user_id,player_name,avatar_data_url,best_combo,reel_sessions,last_played_at,equipped_border,equipped_font) VALUES(?,?,?,?,?,?,?,?,?,?)",seasonId,index+1,player.userId(),player.playerName(),player.avatarDataUrl(),player.bestCombo(),player.reelSessions(),player.lastPlayedAt(),player.equippedBorder(),player.equippedFont());
        }
        jdbc.update("INSERT INTO app_metadata(key,value) VALUES('leaderboard_reset_players',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",endAt);
        return new ResetResult(number,number+1,seasonId);
    }

    private String currentStartAt() {
        return jdbc.query("SELECT value FROM app_metadata WHERE key='leaderboard_reset_players'",(rs,n)->rs.getString(1)).stream().findFirst().orElse(null);
    }

    private List<Player> currentPlayers() { return playersBetween(currentStartAt(),null); }

    private List<Player> playersBetween(String startAt,String endAt) {
        return jdbc.query("SELECT u.id user_id,u.name player_name,MAX(u.avatar_data_url) avatar_data_url,MAX(s.best_combo) best_combo,COUNT(*) reel_sessions,MAX(COALESCE(s.finished_at,s.started_at)) last_played_at,u.equipped_border,u.equipped_font " +
            "FROM reel_sessions s JOIN users u ON u.id=s.user_id WHERE (? IS NULL OR julianday(s.started_at)>=julianday(?)) AND (? IS NULL OR julianday(s.started_at)<julianday(?)) GROUP BY u.id,u.name,u.equipped_border,u.equipped_font HAVING MAX(s.best_combo)>0 " +
            "ORDER BY MAX(s.best_combo) DESC,MAX(COALESCE(s.finished_at,s.started_at)) DESC,u.name COLLATE NOCASE ASC LIMIT 100",
            (rs,n)->new Player(rs.getString("user_id"),rs.getString("player_name"),rs.getString("avatar_data_url"),rs.getInt("best_combo"),rs.getInt("reel_sessions"),rs.getString("last_played_at"),rs.getString("equipped_border"),rs.getString("equipped_font")),startAt,startAt,endAt,endAt);
    }

    private List<RankedPlayer> rank(List<Player> players) {
        return IntStream.range(0,players.size()).mapToObj(index->{Player player=players.get(index);return new RankedPlayer(index+1,player.userId(),player.playerName(),player.avatarDataUrl(),player.bestCombo(),player.reelSessions(),player.lastPlayedAt(),player.equippedBorder(),player.equippedFont());}).toList();
    }
}
