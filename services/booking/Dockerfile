FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /app

COPY pom.xml .
COPY checkstyle.xml .
COPY libs libs
COPY services services

RUN --mount=type=cache,target=/root/.m2 mvn -B package -pl services/booking -am -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/services/booking/target/*.jar app.jar

EXPOSE 8083 9093

ENTRYPOINT ["java", "-jar", "app.jar"]
