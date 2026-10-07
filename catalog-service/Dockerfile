FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY catalog-service/pom.xml catalog-service/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl catalog-service -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY catalog-service/src catalog-service/src

# Build the application
RUN mvn -B package -pl catalog-service -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/catalog-service/target/*.jar app.jar

EXPOSE 8082 9092

ENTRYPOINT ["java", "-jar", "app.jar"]
