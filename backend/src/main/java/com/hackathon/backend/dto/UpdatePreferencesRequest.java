package com.hackathon.backend.dto;

import jakarta.validation.constraints.Size;

public record UpdatePreferencesRequest(
        @Size(max = 10, message = "themeMode no puede superar 10 caracteres")
        String themeMode,

        @Size(max = 20, message = "accentTheme no puede superar 20 caracteres")
        String accentTheme,

        @Size(max = 10, message = "customAccentHex no puede superar 10 caracteres")
        String customAccentHex,

        @Size(max = 10, message = "currency no puede superar 10 caracteres")
        String currency,

        @Size(max = 5, message = "language no puede superar 5 caracteres")
        String language) {
}
