FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY analytics-service/pom.xml analytics-service/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl analytics-service -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY analytics-service/src analytics-service/src

# Build the application
RUN mvn -B package -pl analytics-service -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/analytics-service/target/*.jar app.jar

EXPOSE 8086 9096

ENTRYPOINT ["java", "-jar", "app.jar"]
