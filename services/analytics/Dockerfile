FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /app

COPY pom.xml .
COPY checkstyle.xml .
COPY libs libs
COPY services services

RUN --mount=type=cache,target=/root/.m2 mvn -B package -pl services/analytics -am -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/services/analytics/target/*.jar app.jar

EXPOSE 8086 9096

ENTRYPOINT ["java", "-jar", "app.jar"]
