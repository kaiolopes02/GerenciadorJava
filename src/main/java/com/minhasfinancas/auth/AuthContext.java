package com.minhasfinancas.auth;

public record AuthContext(String userId, String kind, String email, String name, String picture, String token) {

    public boolean anonymous() {
        return "anonymous".equals(kind);
    }
}
