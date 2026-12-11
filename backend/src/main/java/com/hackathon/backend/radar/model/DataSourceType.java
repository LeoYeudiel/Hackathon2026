package com.hackathon.backend.radar.model;

public enum DataSourceType {
    INVOICES_CSV("raw/facturas", "Facturas Operativas (CSV)"),
    INVENTORY("raw/inventario", "Inventario e Insumos (JSON/CSV)"),
    ENERGY_LOGISTICS_JSON("raw/energia_logistica", "Energía y Logística (JSON)");

    private final String s3Folder;
    private final String displayName;

    DataSourceType(String s3Folder, String displayName) {
        this.s3Folder = s3Folder;
        this.displayName = displayName;
    }

    public String getS3Folder() {
        return s3Folder;
    }

    public String getDisplayName() {
        return displayName;
    }
}
