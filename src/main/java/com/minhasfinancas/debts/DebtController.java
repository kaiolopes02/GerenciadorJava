package com.minhasfinancas.debts;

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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/debts")
public class DebtController {

    private final DebtService debts;

    public DebtController(DebtService debts) {
        this.debts = debts;
    }

    public record DebtRequest(String name, String kind, Long totalCents, String dueDate) {}

    public record PaymentRequest(Long amountCents, String date, String note) {}

    public record TotalRequest(Long totalCents) {}

    @GetMapping
    public Map<String, Object> list(@RequestAttribute("auth") AuthContext auth,
                                    @RequestParam(required = false) String kind) {
        return Map.of("items", debts.list(auth.userId(), kind));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(@RequestAttribute("auth") AuthContext auth,
                                                      @RequestBody DebtRequest body) {
        return ResponseEntity.status(201)
                .body(debts.create(auth.userId(), body.name(), body.kind(), body.totalCents(), body.dueDate()));
    }

    @PutMapping("/{id}")
    public Map<String, Object> update(@RequestAttribute("auth") AuthContext auth, @PathVariable String id,
                                      @RequestBody DebtRequest body) {
        return debts.update(auth.userId(), id, body.name(), body.kind(), body.totalCents(), body.dueDate());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        debts.delete(auth.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/payments")
    public Map<String, Object> payments(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        List<Map<String, Object>> items = debts.payments(auth.userId(), id);
        return Map.of("items", items);
    }

    @PostMapping("/{id}/payments")
    public ResponseEntity<Map<String, Object>> pay(@RequestAttribute("auth") AuthContext auth,
                                                   @PathVariable String id,
                                                   @RequestBody PaymentRequest body) {
        return ResponseEntity.status(201)
                .body(debts.pay(auth.userId(), id, body.amountCents(), body.date(), body.note()));
    }

    @PutMapping("/{id}/payments/total")
    public Map<String, Object> setPaidTotal(@RequestAttribute("auth") AuthContext auth,
                                            @PathVariable String id,
                                            @RequestBody TotalRequest body) {
        return debts.setPaidTotal(auth.userId(), id, body.totalCents());
    }

    @DeleteMapping("/{id}/payments/{paymentId}")
    public ResponseEntity<Void> deletePayment(@RequestAttribute("auth") AuthContext auth,
                                              @PathVariable String id,
                                              @PathVariable String paymentId) {
        debts.deletePayment(auth.userId(), id, paymentId);
        return ResponseEntity.noContent().build();
    }
}
