FROM maven:3.9-eclipse-temurin-21-alpine AS builder
WORKDIR /app

# Copy root pom
COPY pom.xml .
# Copy common module pom
COPY tickeasy-common/pom.xml tickeasy-common/
# Copy service pom
COPY booking-service/pom.xml booking-service/

# Resolve dependencies
RUN mvn -B dependency:go-offline -pl booking-service -am

# Copy source codes
COPY tickeasy-common/src tickeasy-common/src
COPY booking-service/src booking-service/src

# Build the application
RUN mvn -B package -pl booking-service -am -DskipTests

# Stage 2: Runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/booking-service/target/*.jar app.jar

EXPOSE 8083 9093

ENTRYPOINT ["java", "-jar", "app.jar"]
