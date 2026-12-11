package com.hackathon.backend.dto;

import com.hackathon.backend.model.Role;
import com.hackathon.backend.model.User;
import java.time.Instant;

public record UserResponse(
        Long id,
        String cognitoSub,
        String email,
        String fullName,
        Role role,
        boolean active,
        Instant createdAt,
        Instant updatedAt) {

    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getCognitoSub(),
                user.getEmail(),
                user.getFullName(),
                user.getRole(),
                user.isActive(),
                user.getCreatedAt(),
                user.getUpdatedAt());
    }
}
