FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /app

COPY pom.xml .
COPY checkstyle.xml .
COPY libs libs
COPY services services

RUN --mount=type=cache,target=/root/.m2 mvn -B package -pl services/ticketing -am -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/services/ticketing/target/*.jar app.jar

EXPOSE 8085 9095

ENTRYPOINT ["java", "-jar", "app.jar"]
