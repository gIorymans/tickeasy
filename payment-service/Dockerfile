FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY payment-service/pom.xml payment-service/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl payment-service -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY payment-service/src payment-service/src

# Build the application
RUN mvn -B package -pl payment-service -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/payment-service/target/*.jar app.jar

EXPOSE 8084 9094

ENTRYPOINT ["java", "-jar", "app.jar"]
