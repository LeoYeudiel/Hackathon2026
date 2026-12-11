package com.hackathon.backend.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.AwsCredentialsProvider;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.athena.AthenaClient;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;

@Configuration
@EnableConfigurationProperties(AwsRadarProperties.class)
public class AwsRadarConfig {

    @Bean(destroyMethod = "close")
    public AthenaClient athenaClient(AwsS3Properties s3Props) {
        return AthenaClient.builder()
                .region(Region.of(s3Props.getRegion()))
                .credentialsProvider(resolveCredentialsProvider(s3Props))
                .build();
    }

    @Bean(destroyMethod = "close")
    public BedrockRuntimeClient bedrockRuntimeClient(AwsRadarProperties radarProps, AwsS3Properties s3Props) {
        String region = radarProps.getBedrock().getRegion();
        if (region == null || region.isBlank()) {
            region = s3Props.getRegion();
        }
        return BedrockRuntimeClient.builder()
                .region(Region.of(region))
                .credentialsProvider(resolveCredentialsProvider(s3Props))
                .build();
    }

    private AwsCredentialsProvider resolveCredentialsProvider(AwsS3Properties props) {
        if (props.getAccessKey() != null && !props.getAccessKey().isBlank()
                && props.getSecretKey() != null && !props.getSecretKey().isBlank()) {
            return StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(props.getAccessKey().trim(), props.getSecretKey().trim()));
        }
        return DefaultCredentialsProvider.create();
    }
}
