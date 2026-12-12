package com.hackathon.backend.radar.model;

public enum DataSourceType {
    CLOUD_BILLING_CUR(
            "raw/billing_cur",
            "1. Facturación AWS CUR",
            "AWS Billing CUR",
            "01_aws_billing_cur.csv",
            "Líneas de gasto diario por cuenta, entorno, servicio y etiquetas"),
    EC2_COMPUTE(
            "raw/ec2_compute",
            "2. Cómputo Amazon EC2",
            "EC2",
            "02_ec2_compute.csv",
            "Instancias, uso de CPU/RAM y horas ociosas en dev/staging"),
    RDS_DATABASES(
            "raw/rds_databases",
            "3. Bases de Datos RDS",
            "RDS",
            "03_rds_databases.csv",
            "Motores relacionales sobredimensionados y operación 24/7"),
    EBS_STORAGE(
            "raw/ebs_storage",
            "4. Volúmenes Amazon EBS",
            "EBS",
            "04_ebs_storage.csv",
            "Volúmenes unattached y almacenamiento bloque huérfano"),
    S3_OBJECTS(
            "raw/s3_objects",
            "5. Buckets Amazon S3",
            "S3",
            "05_s3_objects.csv",
            "Almacenamiento frío en Standard sin reglas de Lifecycle"),
    VPC_NAT_TRANSFER(
            "raw/vpc_nat_transfer",
            "6. NAT Gateway & Red",
            "NAT Gateway",
            "06_vpc_nat_transfer.csv",
            "Picos de transferencia saliente sin VPC Gateway Endpoint"),
    ELB_EIP_NETWORK(
            "raw/elb_eip_network",
            "7. Load Balancers & EIP",
            "ELB",
            "07_elb_eip_network.csv",
            "Balanceadores con cero tráfico e IPs elásticas sin asociar"),
    LAMBDA_SERVERLESS(
            "raw/lambda_serverless",
            "8. AWS Lambda Serverless",
            "Lambda",
            "08_lambda_serverless.csv",
            "Tormentas de reintentos y alta tasa de error disparando costo"),
    CLOUDWATCH_LOGS(
            "raw/cloudwatch_logs",
            "9. Amazon CloudWatch Logs",
            "CloudWatch",
            "09_cloudwatch_logs.csv",
            "Ingesta masiva de logs debug sin política de retención"),
    BEDROCK_GENAI(
            "raw/bedrock_genai",
            "10. Amazon Bedrock GenAI",
            "Amazon Bedrock",
            "10_bedrock_genai.csv",
            "Picos de tokens en modelos premium sin routing ni caché");

    private final String s3Folder;
    private final String displayName;
    private final String serviceName;
    private final String sampleFileName;
    private final String description;

    DataSourceType(
            String s3Folder,
            String displayName,
            String serviceName,
            String sampleFileName,
            String description) {
        this.s3Folder = s3Folder;
        this.displayName = displayName;
        this.serviceName = serviceName;
        this.sampleFileName = sampleFileName;
        this.description = description;
    }

    public String getS3Folder() {
        return s3Folder;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getServiceName() {
        return serviceName;
    }

    public String getSampleFileName() {
        return sampleFileName;
    }

    public String getDescription() {
        return description;
    }
}
