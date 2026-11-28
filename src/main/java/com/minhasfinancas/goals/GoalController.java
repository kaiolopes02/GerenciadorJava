package com.minhasfinancas.goals;

import com.minhasfinancas.auth.AuthContext;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/goals")
public class GoalController {

    private final GoalService goals;

    public GoalController(GoalService goals) {
        this.goals = goals;
    }

    public record GoalRequest(String name, Long targetCents, String deadline) {}

    public record DepositRequest(Long amountCents, String date, String note) {}

    public record TotalRequest(Long totalCents) {}

    @GetMapping
    public Map<String, Object> list(@RequestAttribute("auth") AuthContext auth) {
        return Map.of("items", goals.list(auth.userId()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(@RequestAttribute("auth") AuthContext auth,
                                                      @RequestBody GoalRequest body) {
        return ResponseEntity.status(201)
                .body(goals.create(auth.userId(), body.name(), body.targetCents(), body.deadline()));
    }

    @PutMapping("/{id}")
    public Map<String, Object> update(@RequestAttribute("auth") AuthContext auth, @PathVariable String id,
                                      @RequestBody GoalRequest body) {
        return goals.update(auth.userId(), id, body.name(), body.targetCents(), body.deadline());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        goals.delete(auth.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/deposits")
    public Map<String, Object> deposits(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        List<Map<String, Object>> items = goals.deposits(auth.userId(), id);
        return Map.of("items", items);
    }

    @PostMapping("/{id}/deposits")
    public ResponseEntity<Map<String, Object>> deposit(@RequestAttribute("auth") AuthContext auth,
                                                       @PathVariable String id,
                                                       @RequestBody DepositRequest body) {
        return ResponseEntity.status(201)
                .body(goals.deposit(auth.userId(), id, body.amountCents(), body.date(), body.note()));
    }

    @PutMapping("/{id}/deposits/total")
    public Map<String, Object> setDepositedTotal(@RequestAttribute("auth") AuthContext auth,
                                                 @PathVariable String id,
                                                 @RequestBody TotalRequest body) {
        return goals.setDepositedTotal(auth.userId(), id, body.totalCents());
    }

    @DeleteMapping("/{id}/deposits/{depositId}")
    public ResponseEntity<Void> deleteDeposit(@RequestAttribute("auth") AuthContext auth,
                                              @PathVariable String id,
                                              @PathVariable String depositId) {
        goals.deleteDeposit(auth.userId(), id, depositId);
        return ResponseEntity.noContent().build();
    }
}
