package com.minhasfinancas.store;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Acesso a documentos. Toda consulta por dono passa por aqui, para que a
 * checagem de ownerId exista em um único lugar.
 */
public interface Store {

    Optional<Map<String, Object>> get(String collection, String id);

    void put(String collection, String id, Map<String, Object> data);

    void delete(String collection, String id);

    /**
     * Consulta com filtros de igualdade, faixa opcional em um campo, ordenação
     * e limite. O campo "id" é injetado no resultado.
     */
    List<Map<String, Object>> query(String collection,
                                    Map<String, Object> equals,
                                    String rangeField,
                                    Object rangeFrom,
                                    Object rangeTo,
                                    String orderBy,
                                    boolean descending,
                                    Integer limit);
}
