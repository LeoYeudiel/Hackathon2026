package com.hackathon.backend.service;

import com.hackathon.backend.dto.ManageUserRequest;
import com.hackathon.backend.dto.RegisterUserRequest;
import com.hackathon.backend.dto.SyncUserProfileRequest;
import com.hackathon.backend.dto.UpdatePreferencesRequest;
import com.hackathon.backend.dto.UpdateUserRequest;
import com.hackathon.backend.dto.UserActivityResponse;
import com.hackathon.backend.dto.UserResponse;
import com.hackathon.backend.exception.ResourceNotFoundException;
import com.hackathon.backend.model.Role;
import com.hackathon.backend.model.User;
import com.hackathon.backend.repository.UserRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final UserActivityService activityService;

    public UserService(UserRepository userRepository, UserActivityService activityService) {
        this.userRepository = userRepository;
        this.activityService = activityService;
    }

    /**
     * Registra un usuario en base de datos inmediatamente despues de completar SignUp en Cognito.
     */
    @Transactional
    public UserResponse registerFromSignUp(RegisterUserRequest request) {
        String cleanSub = request.cognitoSub().trim();
        String cleanEmail = request.email().trim().toLowerCase();
        String cleanFullName = request.fullName().trim();

        User existing = userRepository.findByCognitoSub(cleanSub)
                .or(() -> userRepository.findByEmail(cleanEmail))
                .orElse(null);

        if (existing != null) {
            if (existing.getCognitoSub() == null
                    || existing.getCognitoSub().isBlank()
                    || existing.getCognitoSub().startsWith("pending-")
                    || existing.getCognitoSub().startsWith("managed-")) {
                existing.setCognitoSub(cleanSub);
            }
            if (existing.getEmail() == null || existing.getEmail().endsWith("@cognito.local")) {
                existing.setEmail(cleanEmail);
            }
            if (existing.getFullName() == null
                    || existing.getFullName().isBlank()
                    || existing.getFullName().endsWith("@cognito.local")) {
                existing.setFullName(cleanFullName);
            }
            return UserResponse.from(userRepository.save(existing));
        }

        User newUser = new User(cleanSub, cleanEmail, cleanFullName, Role.USER);
        newUser.setActive(true);
        User saved = userRepository.save(newUser);
        activityService.record(
                cleanSub,
                "Registro de cuenta en plataforma",
                "Cuenta registrada en MySQL para " + cleanEmail,
                "AWS Cognito SignUp");
        return UserResponse.from(saved);
    }

    /**
     * Sincroniza o repara correo y nombre real (provenientes del idToken/SignUp)
     * cuando el accessToken de Cognito no incluye dichos claims.
     */
    @Transactional
    public UserResponse syncFromJwt(Jwt jwt, SyncUserProfileRequest request) {
        String sub = jwt.getSubject();
        String candidateEmail = firstNonBlank(
                jwt.getClaimAsString("email"),
                request != null ? request.email() : null);
        String cleanEmail = candidateEmail != null ? candidateEmail.trim().toLowerCase() : null;

        String candidateName = firstNonBlank(
                jwt.getClaimAsString("name"),
                jwt.getClaimAsString("cognito:username"),
                request != null ? request.fullName() : null);
        String cleanName = candidateName != null ? candidateName.trim() : null;

        User existing = userRepository.findByCognitoSub(sub).orElse(null);
        if (existing == null && cleanEmail != null) {
            existing = userRepository.findByEmail(cleanEmail).orElse(null);
            if (existing != null) {
                existing.setCognitoSub(sub);
            }
        }

        if (existing != null) {
            if (cleanEmail != null
                    && !cleanEmail.endsWith("@cognito.local")
                    && (existing.getEmail() == null || existing.getEmail().endsWith("@cognito.local"))
                    && !userRepository.existsByEmailAndIdNot(cleanEmail, existing.getId())) {
                existing.setEmail(cleanEmail);
            }
            if (cleanName != null
                    && !cleanName.endsWith("@cognito.local")
                    && (existing.getFullName() == null
                            || existing.getFullName().isBlank()
                            || existing.getFullName().endsWith("@cognito.local")
                            || existing.getFullName().equals(existing.getCognitoSub()))) {
                existing.setFullName(cleanName);
            }
            User saved = userRepository.save(existing);
            activityService.record(
                    sub,
                    "Inicio de sesión verificado",
                    "Sesión sincronizada con AWS Cognito (" + saved.getEmail() + ")",
                    "OAuth2 JWT");
            return UserResponse.from(saved);
        }

        String resolvedEmail = cleanEmail != null ? cleanEmail : sub + "@cognito.local";
        String resolvedName = cleanName != null ? cleanName : resolvedEmail;
        Role role = resolveRole(jwt);

        User newUser = new User(sub, resolvedEmail, resolvedName, role);
        User saved = userRepository.save(newUser);
        activityService.record(
                sub,
                "Alta e inicio de sesión inicial",
                "Usuario sincronizado por primera vez (" + resolvedEmail + ")",
                "OAuth2 JWT");
        return UserResponse.from(saved);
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
        if (request.phone() != null) {
            user.setPhone(normalizeOptionalText(request.phone()));
        }
        if (request.bio() != null) {
            user.setBio(normalizeOptionalText(request.bio()));
        }
        if (request.currency() != null && !request.currency().isBlank()) {
            user.setCurrency(request.currency().trim().toUpperCase());
        }
        User saved = userRepository.save(user);
        activityService.record(
                jwt.getSubject(),
                "Actualización de perfil",
                "Datos actualizados para " + saved.getFullName() + " (" + saved.getCurrency() + ")",
                "Perfil Web");
        return UserResponse.from(saved);
    }

    @Transactional
    public UserResponse updatePreferences(Jwt jwt, UpdatePreferencesRequest request) {
        User user = resolveOrCreateUser(jwt);
        if (request.themeMode() != null && !request.themeMode().isBlank()) {
            String mode = request.themeMode().trim().toLowerCase();
            if ("dark".equals(mode) || "light".equals(mode)) {
                user.setThemeMode(mode);
            }
        }
        if (request.accentTheme() != null && !request.accentTheme().isBlank()) {
            user.setAccentTheme(request.accentTheme().trim().toLowerCase());
        }
        if (request.customAccentHex() != null && !request.customAccentHex().isBlank()) {
            user.setCustomAccentHex(request.customAccentHex().trim().toLowerCase());
        }
        if (request.currency() != null && !request.currency().isBlank()) {
            String cur = request.currency().trim().toUpperCase();
            if ("USD".equals(cur) || "EUR".equals(cur) || "MXN".equals(cur)) {
                user.setCurrency(cur);
            }
        }
        if (request.language() != null && !request.language().isBlank()) {
            String lang = request.language().trim().toLowerCase();
            if ("es".equals(lang) || "en".equals(lang)) {
                user.setLanguage(lang);
            }
        }
        User saved = userRepository.save(user);
        activityService.record(
                jwt.getSubject(),
                "Preferencias visuales actualizadas",
                String.format(
                        "Tema %s • Acento %s • %s • %s",
                        saved.getThemeMode(),
                        saved.getAccentTheme(),
                        saved.getCurrency(),
                        saved.getLanguage().toUpperCase()),
                "Interfaz Glassmorphism");
        return UserResponse.from(saved);
    }

    @Transactional
    public UserResponse updateCurrentUserRole(Jwt jwt, Role targetRole) {
        User user = resolveOrCreateUser(jwt);
        user.setRole(targetRole);
        User saved = userRepository.save(user);
        activityService.record(
                jwt.getSubject(),
                "Cambio de rol de acceso",
                "Rol cambiado a " + saved.getRole().name(),
                "Seguridad");
        return UserResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<UserActivityResponse> getRecentActivity(Jwt jwt) {
        return activityService.getRecentActivity(jwt.getSubject());
    }

    /**
     * Lista todos los usuarios si el solicitante tiene rol ADMIN en base de datos
     * o pertenece al grupo ADMIN en AWS Cognito.
     */
    @Transactional
    public List<UserResponse> findAllForAdmin(Jwt jwt) {
        assertAdmin(jwt);
        return userRepository.findAll(Sort.by(Sort.Direction.DESC, "id")).stream()
                .map(UserResponse::from)
                .toList();
    }

    @Transactional
    public UserResponse createUser(Jwt jwt, ManageUserRequest request) {
        assertAdmin(jwt);
        String cleanEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmail(cleanEmail)) {
            throw new IllegalStateException("Ya existe un usuario con ese correo electrónico.");
        }

        User newUser = new User(
                "managed-" + UUID.randomUUID(),
                cleanEmail,
                request.fullName().trim(),
                request.role());
        newUser.setPhone(normalizeOptionalText(request.phone()));
        newUser.setActive(request.active());

        User saved = userRepository.save(newUser);
        activityService.record(
                jwt.getSubject(),
                "Alta de usuario en plataforma",
                "Se creó a " + saved.getFullName() + " (" + saved.getRole() + ")",
                "Gestión Usuarios");
        return UserResponse.from(saved);
    }

    @Transactional
    public UserResponse updateUser(Jwt jwt, Long id, ManageUserRequest request) {
        assertAdmin(jwt);
        User existing = findByIdOrThrow(id);
        String cleanEmail = request.email().trim().toLowerCase();

        if (userRepository.existsByEmailAndIdNot(cleanEmail, id)) {
            throw new IllegalStateException("Ya existe otro usuario con ese correo electrónico.");
        }

        existing.setFullName(request.fullName().trim());
        existing.setEmail(cleanEmail);
        existing.setPhone(normalizeOptionalText(request.phone()));
        existing.setRole(request.role());
        existing.setActive(request.active());

        User saved = userRepository.save(existing);
        activityService.record(
                jwt.getSubject(),
                "Edición de usuario",
                "Se actualizó a " + saved.getFullName() + " (" + saved.getEmail() + ")",
                "Gestión Usuarios");
        return UserResponse.from(saved);
    }

    @Transactional
    public UserResponse updateUserStatus(Jwt jwt, Long id, boolean active) {
        assertAdmin(jwt);
        User existing = findByIdOrThrow(id);
        existing.setActive(active);
        User saved = userRepository.save(existing);
        activityService.record(
                jwt.getSubject(),
                active ? "Habilitación de usuario" : "Deshabilitación de usuario",
                saved.getFullName() + " ahora está " + (active ? "habilitado" : "deshabilitado"),
                "Gestión Usuarios");
        return UserResponse.from(saved);
    }

    @Transactional
    public void deleteUser(Jwt jwt, Long id) {
        assertAdmin(jwt);
        User existing = findByIdOrThrow(id);
        userRepository.delete(existing);
        activityService.record(
                jwt.getSubject(),
                "Eliminación de usuario",
                "Se eliminó el usuario " + existing.getFullName() + " (" + existing.getEmail() + ")",
                "Gestión Usuarios");
    }

    private void assertAdmin(Jwt jwt) {
        User requester = resolveOrCreateUser(jwt);
        boolean isAdmin = requester.getRole() == Role.ADMIN || resolveRole(jwt) == Role.ADMIN;
        if (!isAdmin) {
            throw new AccessDeniedException("Se requiere rol ADMIN para gestionar usuarios.");
        }
    }

    private User findByIdOrThrow(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Usuario no encontrado con id: " + id));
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

    private String normalizeOptionalText(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String firstNonBlank(String... values) {
        if (values == null) {
            return null;
        }
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v;
            }
        }
        return null;
    }
}
