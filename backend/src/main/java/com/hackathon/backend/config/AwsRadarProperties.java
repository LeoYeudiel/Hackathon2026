package com.hackathon.backend.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.aws.radar")
public class AwsRadarProperties {

    private boolean allowAnonymousLocal = false;
    private boolean s3IngestionEnabled = false;
    private String sampleDataDir = "../sample-data";
    private boolean useCompactSampleData = false;
    private AthenaProperties athena = new AthenaProperties();
    private BedrockProperties bedrock = new BedrockProperties();

    public boolean isAllowAnonymousLocal() {
        return allowAnonymousLocal;
    }

    public void setAllowAnonymousLocal(boolean allowAnonymousLocal) {
        this.allowAnonymousLocal = allowAnonymousLocal;
    }

    public boolean isS3IngestionEnabled() {
        return s3IngestionEnabled;
    }

    public void setS3IngestionEnabled(boolean s3IngestionEnabled) {
        this.s3IngestionEnabled = s3IngestionEnabled;
    }

    public String getSampleDataDir() {
        return sampleDataDir;
    }

    public void setSampleDataDir(String sampleDataDir) {
        this.sampleDataDir = sampleDataDir;
    }

    public boolean isUseCompactSampleData() {
        return useCompactSampleData;
    }

    public void setUseCompactSampleData(boolean useCompactSampleData) {
        this.useCompactSampleData = useCompactSampleData;
    }

    public AthenaProperties getAthena() {
        return athena;
    }

    public void setAthena(AthenaProperties athena) {
        this.athena = athena;
    }

    public BedrockProperties getBedrock() {
        return bedrock;
    }

    public void setBedrock(BedrockProperties bedrock) {
        this.bedrock = bedrock;
    }

    public static class AthenaProperties {
        private boolean enabled = false;
        private String database = "cloud_finops_radar_db";
        private String workgroup = "primary";
        private String outputLocation = "";
        private int timeoutSeconds = 20;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getDatabase() {
            return database;
        }

        public void setDatabase(String database) {
            this.database = database;
        }

        public String getWorkgroup() {
            return workgroup;
        }

        public void setWorkgroup(String workgroup) {
            this.workgroup = workgroup;
        }

        public String getOutputLocation() {
            return outputLocation;
        }

        public void setOutputLocation(String outputLocation) {
            this.outputLocation = outputLocation;
        }

        public int getTimeoutSeconds() {
            return timeoutSeconds;
        }

        public void setTimeoutSeconds(int timeoutSeconds) {
            this.timeoutSeconds = timeoutSeconds;
        }
    }

    public static class BedrockProperties {
        private boolean enabled = false;
        private String region = "us-east-1";
        private String modelId = "us.anthropic.claude-3-5-haiku-20241022-v1:0";
        private int maxTokens = 1400;

        public boolean isEnabled() {
            return enabled;
        }

        public void setEnabled(boolean enabled) {
            this.enabled = enabled;
        }

        public String getRegion() {
            return region;
        }

        public void setRegion(String region) {
            this.region = region;
        }

        public String getModelId() {
            return modelId;
        }

        public void setModelId(String modelId) {
            this.modelId = modelId;
        }

        public int getMaxTokens() {
            return maxTokens;
        }

        public void setMaxTokens(int maxTokens) {
            this.maxTokens = maxTokens;
        }
    }
}
