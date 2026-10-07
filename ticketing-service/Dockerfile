FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY ticketing-service/pom.xml ticketing-service/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl ticketing-service -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY ticketing-service/src ticketing-service/src

# Build the application
RUN mvn -B package -pl ticketing-service -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/ticketing-service/target/*.jar app.jar

EXPOSE 8085 9095

ENTRYPOINT ["java", "-jar", "app.jar"]
