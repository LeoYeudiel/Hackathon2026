package com.hackathon.backend.dto;

import com.hackathon.backend.model.UserActivity;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

public record UserActivityResponse(
        Long id,
        String action,
        String detail,
        String date,
        String device) {

    private static final DateTimeFormatter FORMATTER =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneOffset.UTC);

    public static UserActivityResponse from(UserActivity entity) {
        return new UserActivityResponse(
                entity.getId(),
                entity.getAction(),
                entity.getDetail(),
                entity.getCreatedAt() != null ? FORMATTER.format(entity.getCreatedAt()) : "",
                entity.getDevice());
    }
}
