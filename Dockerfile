# Estágio 1: build do SPA (TypeScript + Vite + PWA)
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Estágio 2: build do backend Java 21 com o SPA embutido em /static
FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /build
COPY pom.xml ./
RUN mvn -B -q -DskipTests dependency:go-offline
COPY src ./src
COPY --from=web /web/dist ./src/main/resources/static
RUN mvn -B -q -DskipTests package

# Estágio 3: imagem final mínima, usuário sem privilégios
# glibc, não Alpine: a lib nativa do grpc-netty (tcnative) usada pelo Firestore
# segfaulta em musl no CPU do Render. Ver hs_err_pid1.log do deploy de 27/11.
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 10001 app
COPY --from=api /build/target/minhas-financas.jar ./app.jar
RUN chown -R app:app /app
USER app
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-XX:+UseSerialGC", "-jar", "app.jar"]
