FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY api-gateway/pom.xml api-gateway/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl api-gateway -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY api-gateway/src api-gateway/src

# Build the application
RUN mvn -B package -pl api-gateway -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/api-gateway/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "app.jar"]
