package com.hackathon.backend.service;

import com.hackathon.backend.dto.UpdateUserRequest;
import com.hackathon.backend.dto.UserResponse;
import com.hackathon.backend.model.Role;
import com.hackathon.backend.model.User;
import com.hackathon.backend.repository.UserRepository;
import java.util.List;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    /**
     * Busca el usuario por su Cognito "sub". Si es la primera vez que accede,
     * sincroniza y crea su registro en la base de datos relacional.
     */
    @Transactional
    public UserResponse getOrSyncFromJwt(Jwt jwt) {
        User user = resolveOrCreateUser(jwt);
        return UserResponse.from(user);
    }

    @Transactional
    public UserResponse updateProfile(Jwt jwt, UpdateUserRequest request) {
        User user = resolveOrCreateUser(jwt);
        user.setFullName(request.fullName().trim());
        User saved = userRepository.save(user);
        return UserResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<UserResponse> findAll() {
        return userRepository.findAll().stream()
                .map(UserResponse::from)
                .toList();
    }

    private User resolveOrCreateUser(Jwt jwt) {
        String cognitoSub = jwt.getSubject();
        return userRepository.findByCognitoSub(cognitoSub)
                .orElseGet(() -> createUserFromJwt(jwt));
    }

    private User createUserFromJwt(Jwt jwt) {
        String sub = jwt.getSubject();
        String email = jwt.getClaimAsString("email");
        if (email == null || email.isBlank()) {
            email = sub + "@cognito.local";
        }

        String fullName = jwt.getClaimAsString("name");
        if (fullName == null || fullName.isBlank()) {
            fullName = jwt.getClaimAsString("cognito:username");
        }
        if (fullName == null || fullName.isBlank()) {
            fullName = email;
        }

        Role role = resolveRole(jwt);
        User newUser = new User(sub, email, fullName, role);
        return userRepository.save(newUser);
    }

    private Role resolveRole(Jwt jwt) {
        List<String> groups = jwt.getClaimAsStringList("cognito:groups");
        if (groups != null) {
            boolean isAdmin = groups.stream()
                    .anyMatch(group -> "ADMIN".equalsIgnoreCase(group) || "ROLE_ADMIN".equalsIgnoreCase(group));
            if (isAdmin) {
                return Role.ADMIN;
            }
        }
        return Role.USER;
    }
}
