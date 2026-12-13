package com.hackathon.backend.controller;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UserControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void publicPingShouldBeAccessibleWithoutToken() throws Exception {
        mockMvc.perform(get("/api/public/ping"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/api/public/exchange-rates"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.base").value("USD"))
                .andExpect(jsonPath("$.rates.USD").value(1.0))
                .andExpect(jsonPath("$.rates.EUR").isNumber())
                .andExpect(jsonPath("$.rates.MXN").isNumber());
    }

    @Test
    void openApiDocsShouldBeAccessibleWithoutToken() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").exists())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth").exists());
    }

    @Test
    void protectedEndpointShouldReturnUnauthorizedWithoutToken() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void authenticatedUserShouldSyncAndUpdateFullProfile() throws Exception {
        var userJwt = jwt().jwt(j -> j
                .subject("sub-alice-001")
                .claim("email", "alice@example.com")
                .claim("name", "Alice Demo"));

        mockMvc.perform(get("/api/users/me").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cognitoSub").value("sub-alice-001"))
                .andExpect(jsonPath("$.email").value("alice@example.com"))
                .andExpect(jsonPath("$.fullName").value("Alice Demo"))
                .andExpect(jsonPath("$.role").value("USER"));

        mockMvc.perform(put("/api/users/me")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Alice Updated",
                                  "phone": "+52 55 9999 0000",
                                  "bio": "Arquitecta FinOps",
                                  "currency": "USD"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Alice Updated"))
                .andExpect(jsonPath("$.phone").value("+52 55 9999 0000"))
                .andExpect(jsonPath("$.bio").value("Arquitecta FinOps"))
                .andExpect(jsonPath("$.currency").value("USD"));

        mockMvc.perform(patch("/api/users/me/preferences")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "themeMode": "dark",
                                  "accentTheme": "blue",
                                  "customAccentHex": "#3b82f6",
                                  "currency": "MXN",
                                  "language": "en"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.themeMode").value("dark"))
                .andExpect(jsonPath("$.accentTheme").value("blue"))
                .andExpect(jsonPath("$.currency").value("MXN"))
                .andExpect(jsonPath("$.language").value("en"));

        mockMvc.perform(get("/api/users/me/activity").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void regularUsersShouldBeForbiddenFromUserManagement() throws Exception {
        var regularJwt = jwt()
                .jwt(j -> j.subject("sub-regular-list-001").claim("email", "regular-list@example.com"))
                .authorities(new SimpleGrantedAuthority("ROLE_USER"));

        mockMvc.perform(get("/api/users").with(regularJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/users")
                        .with(regularJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "No Permitido",
                                  "email": "nopermitido@example.com",
                                  "phone": "+52 55 1111 2222",
                                  "role": "USER",
                                  "active": true
                                }
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void authenticatedUserShouldSwitchRoleAndPerformFullCrud() throws Exception {
        var userJwt = jwt().jwt(j -> j
                .subject("sub-role-crud-001")
                .claim("email", "crud-admin@example.com")
                .claim("name", "CRUD Admin"));

        mockMvc.perform(get("/api/users/me").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("USER"));

        mockMvc.perform(patch("/api/users/me/role")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"));

        String createdJson = mockMvc.perform(post("/api/users")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Carlos FinOps",
                                  "email": "carlos.finops@example.com",
                                  "phone": "+52 55 2222 3333",
                                  "role": "USER",
                                  "active": true
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fullName").value("Carlos FinOps"))
                .andExpect(jsonPath("$.phone").value("+52 55 2222 3333"))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        JsonNode createdNode = objectMapper.readTree(createdJson);
        long createdId = createdNode.get("id").asLong();

        // Correo duplicado devuelve 409 Conflict
        mockMvc.perform(post("/api/users")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Duplicado",
                                  "email": "carlos.finops@example.com",
                                  "phone": "+52 55 0000 0000",
                                  "role": "USER",
                                  "active": true
                                }
                                """))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/users").with(userJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray());

        mockMvc.perform(put("/api/users/" + createdId)
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Carlos Editado",
                                  "email": "carlos.finops@example.com",
                                  "phone": "+52 55 4444 5555",
                                  "role": "ADMIN",
                                  "active": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Carlos Editado"))
                .andExpect(jsonPath("$.phone").value("+52 55 4444 5555"))
                .andExpect(jsonPath("$.role").value("ADMIN"));

        mockMvc.perform(patch("/api/users/" + createdId + "/status")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(delete("/api/users/" + createdId).with(userJwt))
                .andExpect(status().isNoContent());

        // Volver a USER y comprobar 403 en GET /api/users
        mockMvc.perform(patch("/api/users/me/role")
                        .with(userJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"USER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("USER"));

        mockMvc.perform(get("/api/users").with(userJwt))
                .andExpect(status().isForbidden());
    }

    @Test
    void publicRegisterAndJwtSyncShouldPreserveRealNameAndEmail() throws Exception {
        mockMvc.perform(post("/api/public/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "cognitoSub": "sub-signup-real-001",
                                  "email": "laura.signup@example.com",
                                  "fullName": "Laura SignUp"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.cognitoSub").value("sub-signup-real-001"))
                .andExpect(jsonPath("$.email").value("laura.signup@example.com"))
                .andExpect(jsonPath("$.fullName").value("Laura SignUp"))
                .andExpect(jsonPath("$.role").value("USER"));

        var accessTokenWithoutClaims = jwt().jwt(j -> j.subject("sub-signup-real-001"));

        mockMvc.perform(get("/api/users/me").with(accessTokenWithoutClaims))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("laura.signup@example.com"))
                .andExpect(jsonPath("$.fullName").value("Laura SignUp"));

        var secondAccessToken = jwt().jwt(j -> j.subject("sub-sync-only-002"));

        mockMvc.perform(post("/api/users/me/sync")
                        .with(secondAccessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "diego.sync@example.com",
                                  "fullName": "Diego Sync"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("diego.sync@example.com"))
                .andExpect(jsonPath("$.fullName").value("Diego Sync"));
    }
}
