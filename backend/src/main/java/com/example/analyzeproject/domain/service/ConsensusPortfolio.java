package com.example.analyzeproject.domain.service;

import java.util.HashSet;
import java.util.List;
import java.util.stream.IntStream;

/** Covers six additional ranked numbers with each ticket. */
public final class ConsensusPortfolio {
    public static final String VERSION = "consensus-disjoint-rank-v1";
    private static final int TICKET_SIZE = 6;

    private ConsensusPortfolio() {}

    public static List<List<Integer>> select(List<Integer> ranking, int max, int budget) {
        if ((max != 45 && max != 55) || budget < 1 || budget > AiLabModel.BUDGET || ranking.size() != max
                || new HashSet<>(ranking).size() != max || ranking.stream().anyMatch(n -> n == null || n < 1 || n > max)) {
            throw new IllegalArgumentException("Complete ranking and budget 1..5 required");
        }
        return IntStream.range(0, budget)
                .mapToObj(slot -> ranking.subList(slot * TICKET_SIZE, (slot + 1) * TICKET_SIZE).stream().sorted().toList())
                .toList();
    }
}
