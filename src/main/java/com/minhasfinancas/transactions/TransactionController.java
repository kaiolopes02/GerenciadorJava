package com.minhasfinancas.transactions;

import com.minhasfinancas.api.ApiException;
import com.minhasfinancas.auth.AuthContext;
import com.minhasfinancas.auth.RateLimiter;
import com.minhasfinancas.config.AppProperties;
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

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class TransactionController {

    private final TransactionService transactions;
    private final RateLimiter limiter;
    private final AppProperties props;

    public TransactionController(TransactionService transactions, RateLimiter limiter, AppProperties props) {
        this.transactions = transactions;
        this.limiter = limiter;
        this.props = props;
    }

    @GetMapping("/transactions")
    public Map<String, Object> list(@RequestAttribute("auth") AuthContext auth,
                                    @RequestParam(required = false) String month,
                                    @RequestParam(required = false) String type,
                                    @RequestParam(required = false) String categoryId) {
        return Map.of("items", transactions.list(auth.userId(), month, type, categoryId));
    }

    @PostMapping("/transactions")
    public ResponseEntity<Map<String, Object>> create(@RequestAttribute("auth") AuthContext auth,
                                                      @RequestBody TransactionService.TxInput input) {
        int installments = input.installments() == null ? 1 : Math.max(1, input.installments());
        if (!limiter.allow("docwrite:" + auth.userId(), props.rateLimit().writePerMinute(),
                Duration.ofMinutes(1), installments)) {
            throw ApiException.tooManyRequests("Muitas parcelas. Aguarde um instante.");
        }
        List<Map<String, Object>> created = transactions.create(auth.userId(), input);
        return ResponseEntity.status(201).body(Map.of("items", created));
    }

    @PutMapping("/transactions/{id}")
    public Map<String, Object> update(@RequestAttribute("auth") AuthContext auth,
                                      @PathVariable String id,
                                      @RequestBody TransactionService.TxInput input) {
        return transactions.update(auth.userId(), id, input);
    }

    @DeleteMapping("/transactions/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        transactions.delete(auth.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/transactions/{id}/restore")
    public Map<String, Object> restore(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        return transactions.restore(auth.userId(), id);
    }

    @PostMapping("/transactions/bulk")
    public Map<String, Object> bulk(@RequestAttribute("auth") AuthContext auth,
                                    @RequestBody TransactionService.BulkInput input) {
        List<String> ids = input.ids() == null ? List.of() : input.ids();
        if (ids.isEmpty() || ids.size() > TransactionService.MAX_BULK) {
            throw ApiException.badRequest("Informe de 1 a " + TransactionService.MAX_BULK + " transações.");
        }
        if (!limiter.allow("docwrite:" + auth.userId(), props.rateLimit().writePerMinute(),
                Duration.ofMinutes(1), ids.size())) {
            throw ApiException.tooManyRequests("Muitas alterações. Aguarde um instante.");
        }
        String action = input.action() == null ? "" : input.action();
        int affected = switch (action) {
            case "delete" -> transactions.deleteMany(auth.userId(), ids);
            case "restore" -> transactions.restoreMany(auth.userId(), ids);
            case "category" -> transactions.setCategoryMany(auth.userId(), ids, input.categoryId());
            default -> throw ApiException.badRequest("action deve ser delete, restore ou category.");
        };
        return Map.of("affected", affected);
    }

    @GetMapping("/summary")
    public Map<String, Object> summary(@RequestAttribute("auth") AuthContext auth,
                                       @RequestParam(required = false) String month) {
        return transactions.summary(auth.userId(), month);
    }
}
