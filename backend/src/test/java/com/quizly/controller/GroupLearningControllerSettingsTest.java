package com.quizly.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.quizly.repository.AuditRepository;
import com.quizly.service.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GroupLearningControllerSettingsTest {
    @Test
    void rejectsSettingsUpdateWhileMatchIsPlaying() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuditRepository audit = mock(AuditRepository.class);
        GroupLearningController controller = new GroupLearningController(jdbc, new ObjectMapper(), audit);
        stubRoom(jdbc, "PLAYING", "COOP", "host-1");
        when(jdbc.queryForList(contains("FROM group_room_players WHERE room_id=? AND user_id=?"), eq(String.class), eq("room-1"), eq("host-1")))
            .thenReturn(List.of("host-1"));

        var auth = auth("host-1");
        var request = new GroupLearningController.CreateRequest("Sala", "QUIZ", "COOP", 2, List.of("quiz-1"), List.of(), 10);

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> controller.updateSettings("ABC12345", request, auth));

        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(jdbc, never()).update(contains("UPDATE group_rooms SET name=?"), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void rejectsSettingsUpdateFromNonHostMember() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuditRepository audit = mock(AuditRepository.class);
        GroupLearningController controller = new GroupLearningController(jdbc, new ObjectMapper(), audit);
        stubRoom(jdbc, "LOBBY", "COOP", "host-1");
        when(jdbc.queryForList(contains("FROM group_room_players WHERE room_id=? AND user_id=?"), eq(String.class), eq("room-1"), eq("player-2")))
            .thenReturn(List.of("player-2"));

        var auth = auth("player-2");
        var request = new GroupLearningController.CreateRequest("Sala", "QUIZ", "COOP", 2, List.of("quiz-1"), List.of(), 10);

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> controller.updateSettings("ABC12345", request, auth));

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
    }

    @Test
    void rejectsSwitchingLobbyToDuelWhenMoreThanTwoPlayersAreInRoom() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuditRepository audit = mock(AuditRepository.class);
        GroupLearningController controller = new GroupLearningController(jdbc, new ObjectMapper(), audit);
        stubRoom(jdbc, "LOBBY", "COOP", "host-1");
        when(jdbc.queryForList(contains("FROM group_room_players WHERE room_id=? AND user_id=?"), eq(String.class), eq("room-1"), eq("host-1")))
            .thenReturn(List.of("host-1"));
        when(jdbc.queryForList(contains("SELECT user_id FROM group_room_players WHERE room_id=? ORDER BY order_index"), eq(String.class), eq("room-1")))
            .thenReturn(List.of("host-1", "player-2", "player-3"));

        var auth = auth("host-1");
        var request = new GroupLearningController.CreateRequest("Sala Duelo", "QUIZ", "DUEL", 2, List.of("quiz-1"), List.of(), 10);

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
            () -> controller.updateSettings("ABC12345", request, auth));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    @Test
    void updatesLobbyRoomSettingsAndRecordsAudit() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuditRepository audit = mock(AuditRepository.class);
        GroupLearningController controller = new GroupLearningController(jdbc, new ObjectMapper(), audit);
        stubRoom(jdbc, "LOBBY", "COOP", "host-1");
        when(jdbc.queryForList(contains("FROM group_room_players WHERE room_id=? AND user_id=?"), eq(String.class), eq("room-1"), eq("host-1")))
            .thenReturn(List.of("host-1"));
        when(jdbc.queryForList(contains("SELECT user_id FROM group_room_players WHERE room_id=? ORDER BY order_index"), eq(String.class), eq("room-1")))
            .thenReturn(List.of("host-1", "player-2"));
        when(jdbc.queryForList(contains("SELECT name,avatar_data_url FROM users"), eq("host-1")))
            .thenReturn(List.of(Map.of("name", "Anfitriao")));
        when(jdbc.query(contains("FROM group_room_players WHERE room_id=? ORDER BY order_index"), any(RowMapper.class), eq("room-1")))
            .thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_players WHERE room_id=? GROUP BY team_no"), any(RowMapper.class), eq("room-1")))
            .thenReturn(List.of());
        when(jdbc.queryForList(contains("FROM group_room_questions r"), eq("room-1"))).thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_switch_requests"), any(RowMapper.class), eq("room-1"))).thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_events"), any(RowMapper.class), eq("room-1"))).thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_messages"), any(RowMapper.class), eq("room-1"))).thenReturn(List.of());

        var auth = auth("host-1");
        var request = new GroupLearningController.CreateRequest("Sala Editada", "REEL", "TEAMS", 4, List.of(), List.of("Ciência"), 15);

        GroupLearningController.RoomView result = controller.updateSettings("ABC12345", request, auth);

        assertEquals("ABC12345", result.code());
        verify(jdbc).update(contains("UPDATE group_rooms SET name=?"), eq("Sala Editada"), eq("REEL"), eq("[]"), eq("[\"Ciência\"]"), eq(15), eq("TEAMS"), eq(4), eq("room-1"));
        verify(audit).record("host-1", "USER", "GROUP_ROOM_SETTINGS_UPDATED", "GROUP_ROOM", "room-1", "mode=REEL;competition=TEAMS");
    }

    @Test
    @SuppressWarnings("unchecked")
    void listsNonFullLobbyAndPlayingRoomsWithMaxCapacityByCompetitionType() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuditRepository audit = mock(AuditRepository.class);
        GroupLearningController controller = new GroupLearningController(jdbc, new ObjectMapper(), audit);
        ResultSet duelRow = mock(ResultSet.class);
        when(duelRow.getString("id")).thenReturn("room-duel");
        when(duelRow.getString("access_code")).thenReturn("DUEL1234");
        when(duelRow.getString("name")).thenReturn("Duelo 1x1");
        when(duelRow.getString("host_name")).thenReturn("Andre");
        when(duelRow.getString("mode")).thenReturn("QUIZ");
        when(duelRow.getString("competition_type")).thenReturn("DUEL");
        when(duelRow.getString("status")).thenReturn("LOBBY");
        when(duelRow.getInt("player_count")).thenReturn(1);
        when(duelRow.getInt("minimum_players")).thenReturn(2);
        when(duelRow.getInt("question_number")).thenReturn(0);
        when(duelRow.getInt("total_questions")).thenReturn(0);
        when(duelRow.getInt("is_member")).thenReturn(0);

        when(jdbc.query(contains("WHERE r.status IN ('LOBBY','PLAYING')"), any(RowMapper.class), eq("user-1")))
            .thenAnswer(invocation -> {
                RowMapper<GroupLearningController.LobbyRoomSummary> mapper = invocation.getArgument(1);
                return List.of(mapper.mapRow(duelRow, 0));
            });

        List<GroupLearningController.LobbyRoomSummary> rooms = controller.listRooms(auth("user-1"));

        assertEquals(1, rooms.size());
        assertEquals(2, rooms.get(0).maxPlayers());
        assertEquals("DUEL1234", rooms.get(0).code());
        verify(jdbc).query(contains("AND COUNT(p.user_id)<(CASE WHEN r.competition_type='DUEL' THEN 2 ELSE 12 END)"), any(RowMapper.class), eq("user-1"));
    }

    @Test
    void allowsExistingMemberToRejoinPlayingRoom() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuditRepository audit = mock(AuditRepository.class);
        GroupLearningController controller = new GroupLearningController(jdbc, new ObjectMapper(), audit);
        stubRoom(jdbc, "PLAYING", "COOP", "host-1");
        when(jdbc.queryForList(contains("FROM group_room_players WHERE room_id=? AND user_id=?"), eq(String.class), eq("room-1"), eq("player-2")))
            .thenReturn(List.of("player-2"));
        when(jdbc.query(contains("FROM group_room_players WHERE room_id=? ORDER BY order_index"), any(RowMapper.class), eq("room-1")))
            .thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_players WHERE room_id=? GROUP BY team_no"), any(RowMapper.class), eq("room-1")))
            .thenReturn(List.of());
        when(jdbc.queryForList(contains("SELECT question_id FROM group_room_questions"), eq(String.class), eq("room-1"), eq(0)))
            .thenReturn(List.of());
        when(jdbc.queryForList(contains("FROM group_room_questions r"), eq("room-1"))).thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_switch_requests"), any(RowMapper.class), eq("room-1"))).thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_events"), any(RowMapper.class), eq("room-1"))).thenReturn(List.of());
        when(jdbc.query(contains("FROM group_room_messages"), any(RowMapper.class), eq("room-1"))).thenReturn(List.of());

        GroupLearningController.RoomView view = controller.join(new GroupLearningController.JoinRequest("ABC12345", null), auth("player-2"));

        assertEquals("ABC12345", view.code());
        verify(jdbc, never()).update(contains("INSERT INTO group_room_players"), any(), any(), any(), any(), any(), any());
    }

    @SuppressWarnings("unchecked")
    private void stubRoom(JdbcTemplate jdbc, String status, String competitionType, String hostUserId) throws Exception {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getString("id")).thenReturn("room-1");
        when(rs.getString("access_code")).thenReturn("ABC12345");
        when(rs.getString("name")).thenReturn("Sala Original");
        when(rs.getString("host_user_id")).thenReturn(hostUserId);
        when(rs.getString("mode")).thenReturn("QUIZ");
        when(rs.getString("quiz_ids")).thenReturn("[\"quiz-1\"]");
        when(rs.getString("categories")).thenReturn("[]");
        when(rs.getInt("question_limit")).thenReturn(10);
        when(rs.getString("status")).thenReturn(status);
        when(rs.getInt("question_number")).thenReturn(0);
        when(rs.getInt("total_questions")).thenReturn(0);
        when(rs.getInt("current_turn_order")).thenReturn(0);
        when(rs.getString("competition_type")).thenReturn(competitionType);
        when(rs.getInt("minimum_players")).thenReturn(2);
        when(jdbc.query(contains("FROM group_rooms WHERE access_code=?"), any(RowMapper.class), anyString()))
            .thenAnswer(invocation -> {
                RowMapper<?> mapper = invocation.getArgument(1);
                return List.of(mapper.mapRow(rs, 0));
            });
    }

    private UsernamePasswordAuthenticationToken auth(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new TokenService.Claims(userId, userId + "@example.test", "USER", 0, 0), null, List.of());
    }
}
