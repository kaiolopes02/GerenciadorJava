package com.minhasfinancas.categories;

import com.minhasfinancas.auth.AuthContext;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/categories")
public class CategoryController {

    private final CategoryService categories;

    public CategoryController(CategoryService categories) {
        this.categories = categories;
    }

    public record CreateRequest(String name, String color, String kind) {}

    @GetMapping
    public Map<String, Object> list(@RequestAttribute("auth") AuthContext auth) {
        List<Map<String, Object>> items = categories.list(auth.userId());
        return Map.of("items", items);
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> create(@RequestAttribute("auth") AuthContext auth,
                                                      @RequestBody CreateRequest body) {
        return ResponseEntity.status(201)
                .body(categories.create(auth.userId(), body.name(), body.color(), body.kind()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@RequestAttribute("auth") AuthContext auth, @PathVariable String id) {
        categories.delete(auth.userId(), id);
        return ResponseEntity.noContent().build();
    }
}
