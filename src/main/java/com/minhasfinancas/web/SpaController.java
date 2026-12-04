package com.minhasfinancas.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {

    @GetMapping({"/", "/transacoes", "/objetivos", "/dividas", "/configuracoes", "/privacidade", "/termos"})
    public String index() {
        return "forward:/index.html";
    }
}
