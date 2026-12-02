package com.minhasfinancas.load;

import io.gatling.javaapi.core.ChainBuilder;
import io.gatling.javaapi.core.ScenarioBuilder;
import io.gatling.javaapi.core.Simulation;
import io.gatling.javaapi.http.HttpProtocolBuilder;

import java.time.Duration;

import static io.gatling.javaapi.core.CoreDsl.forever;
import static io.gatling.javaapi.core.CoreDsl.global;
import static io.gatling.javaapi.core.CoreDsl.jsonPath;
import static io.gatling.javaapi.core.CoreDsl.rampUsers;
import static io.gatling.javaapi.core.CoreDsl.scenario;
import static io.gatling.javaapi.core.CoreDsl.StringBody;
import static io.gatling.javaapi.http.HttpDsl.http;
import static io.gatling.javaapi.http.HttpDsl.status;

/**
 * Carga real contra a API completa: sessão anônima, CSRF, escrita, leitura e exclusão.
 * Uso: mvn gatling:test -Dusers=100 -Dramp=30 -Dhold=60
 */
public class LoadSimulation extends Simulation {

    private final int users = Integer.getInteger("users", 100);
    private final int ramp = Integer.getInteger("ramp", 30);
    private final int hold = Integer.getInteger("hold", 60);
    private final String baseUrl = System.getProperty("baseUrl",
            System.getenv().getOrDefault("BASE_URL", "http://localhost:8080"));

    private final HttpProtocolBuilder protocol = http
            .baseUrl(baseUrl)
            .acceptHeader("application/json")
            .contentTypeHeader("application/json")
            .header("Origin", baseUrl)
            .userAgentHeader("Gatling-LoadTest");

    private final ChainBuilder login = io.gatling.javaapi.core.CoreDsl.exec(
            http("POST /auth/anonymous")
                    .post("/api/v1/auth/anonymous")
                    .check(status().is(200)),
            http("GET /auth/csrf")
                    .get("/api/v1/auth/csrf")
                    .check(status().is(200))
                    .check(jsonPath("$.token").saveAs("csrf"))
    );

    private final ChainBuilder flow = io.gatling.javaapi.core.CoreDsl.exec(
            http("POST /transactions")
                    .post("/api/v1/transactions")
                    .header("X-CSRF-Token", "#{csrf}")
                    .body(StringBody("""
                            {"date":"2026-11-20","description":"Carga Gatling",
                             "amountCents":1990,"type":"expense","paymentMethod":"pix"}
                            """))
                    .check(status().is(201))
                    .check(jsonPath("$.items[0].id").saveAs("txId")),
            http("GET /summary")
                    .get("/api/v1/summary?month=2026-11")
                    .check(status().is(200)),
            http("GET /transactions")
                    .get("/api/v1/transactions?month=2026-11")
                    .check(status().is(200)),
            http("DELETE /transactions")
                    .delete("/api/v1/transactions/#{txId}")
                    .header("X-CSRF-Token", "#{csrf}")
                    .check(status().is(204))
    );

    private final ScenarioBuilder scenario = scenario("fluxo-financeiro")
            .exec(login)
            .forever().on(flow);

    {
        setUp(
                scenario.injectOpen(rampUsers(users).during(Duration.ofSeconds(ramp)))
        )
                .protocols(protocol)
                .maxDuration(Duration.ofSeconds(ramp + hold))
                .assertions(
                        global().responseTime().percentile(95).lt(500),
                        global().responseTime().percentile(99).lt(1000),
                        global().responseTime().mean().lt(500),
                        global().failedRequests().percent().lt(1.0),
                        global().requestsPerSec().gt(1.0)
                );
    }
}
