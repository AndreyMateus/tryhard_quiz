package com.quizly.config;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Date;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** One-time, idempotent import of the previous local SQLite database into a new MySQL schema. */
@Component
public class LegacySqliteImporter {
    private static final List<String> TABLE_ORDER=List.of(
        "users","quizzes","questions","options","learning_classes","quiz_attempts","attempt_answers","app_metadata",
        "user_favorites","audit_logs","reel_sessions","reel_session_categories","reel_answers","experience_events",
        "content_reports","system_notifications","user_notification_reads","review_answers","daily_challenge_completions",
        "daily_challenge_assignments","class_members","class_quizzes","diagnostic_sessions","diagnostic_session_questions",
        "diagnostic_answers","leaderboard_seasons","leaderboard_season_players","group_rooms","group_room_players","group_room_events","group_room_messages",
        "group_room_questions","group_room_switch_requests","forum_posts"
    );

    private final JdbcTemplate mysql;
    public LegacySqliteImporter(JdbcTemplate mysql) { this.mysql=mysql; }

    public void importIfNeeded() {
        Path source=Path.of(System.getenv().getOrDefault("QUIZ_LEGACY_DB_PATH","./data/quizly.db")).toAbsolutePath().normalize();
        if(!Files.isRegularFile(source)||importMarkerExists()) return;
        try(Connection sqlite=DriverManager.getConnection("jdbc:sqlite:"+source)) {
            Set<String> sourceTables=sourceTables(sqlite);
            for(String table:TABLE_ORDER) if(sourceTables.contains(table)) copyTable(sqlite,table);
            mysql.update("INSERT IGNORE INTO app_metadata(`key`,`value`) VALUES('legacy_sqlite_imported',?)",source.toString());
        } catch(Exception exception) {
            throw new IllegalStateException("Falha ao importar os dados do banco SQLite anterior. O banco MySQL não deve ser usado até a importação ser corrigida.",exception);
        }
    }

    private boolean importMarkerExists() {
        Integer count=mysql.queryForObject("SELECT COUNT(*) FROM app_metadata WHERE `key`='legacy_sqlite_imported'",Integer.class);
        return count!=null&&count>0;
    }

    private Set<String> sourceTables(Connection sqlite) throws SQLException {
        Set<String> tables=new HashSet<>();
        try(var statement=sqlite.createStatement();ResultSet rows=statement.executeQuery("SELECT name FROM sqlite_master WHERE type='table'")) {
            while(rows.next()) tables.add(rows.getString(1));
        }
        return tables;
    }

    private void copyTable(Connection sqlite,String table) throws SQLException {
        List<String> columns=new ArrayList<>();
        List<Integer> targetTypes=new ArrayList<>();
        try(Connection targetConnection=mysql.getDataSource().getConnection();ResultSet target=targetConnection.getMetaData().getColumns(targetConnection.getCatalog(),null,table,null)) {
            java.util.Map<String,Integer> targetNames=new java.util.HashMap<>();
            while(target.next()) targetNames.put(target.getString("COLUMN_NAME").toLowerCase(java.util.Locale.ROOT),target.getInt("DATA_TYPE"));
            try(ResultSet sourceMeta=sqlite.getMetaData().getColumns(null,null,table,null)) {
                while(sourceMeta.next()) {
                    String name=sourceMeta.getString("COLUMN_NAME");
                    Integer type=targetNames.get(name.toLowerCase(java.util.Locale.ROOT));
                    if(type==null) continue;
                    columns.add(name);
                    targetTypes.add(type);
                }
            }
        }
        if(columns.isEmpty()) return;
        String quoted=columns.stream().map(name->"`"+name+"`").collect(java.util.stream.Collectors.joining(","));
        String marks=String.join(",",java.util.Collections.nCopies(columns.size(),"?"));
        String sql="INSERT IGNORE INTO `"+table+"` ("+quoted+") VALUES ("+marks+")";
        try(var select=sqlite.createStatement();ResultSet rows=select.executeQuery("SELECT "+quoted+" FROM `"+table+"`")) {
            try(Connection targetConnection=mysql.getDataSource().getConnection();PreparedStatement insert=targetConnection.prepareStatement(sql)) {
                int pending=0;
                while(rows.next()) {
                    for(int i=0;i<columns.size();i++) insert.setObject(i+1,convert(rows.getObject(i+1),targetTypes.get(i)));
                    insert.addBatch();
                    if(++pending%400==0) insert.executeBatch();
                }
                if(pending%400!=0) insert.executeBatch();
            }
        }
    }

    private Object convert(Object value,int targetType) {
        if(value==null)return null;
        if(!(value instanceof String text))return value;
        if(targetType==java.sql.Types.DATE) {
            try{return Date.valueOf(LocalDate.parse(text));}catch(DateTimeParseException ignored){return Date.valueOf(text.substring(0,10));}
        }
        if(targetType==java.sql.Types.TIMESTAMP||targetType==java.sql.Types.TIMESTAMP_WITH_TIMEZONE) {
            try{return Timestamp.from(Instant.parse(text));}catch(DateTimeParseException ignored){}
            try{return Timestamp.from(OffsetDateTime.parse(text).toInstant());}catch(DateTimeParseException ignored){}
            try{return Timestamp.valueOf(LocalDateTime.parse(text.replace(' ','T')));}catch(DateTimeParseException ignored){}
            try{return Timestamp.valueOf(LocalDateTime.ofInstant(Instant.parse(text.substring(0,19)+"Z"),ZoneOffset.UTC));}catch(Exception ignored){}
        }
        return text;
    }
}
