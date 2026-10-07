FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY notification-service/pom.xml notification-service/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl notification-service -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY notification-service/src notification-service/src

# Build the application
RUN mvn -B package -pl notification-service -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/notification-service/target/*.jar app.jar

EXPOSE 8087 9097

ENTRYPOINT ["java", "-jar", "app.jar"]
