package com.example.analyzeproject.application.service;

import com.example.analyzeproject.domain.service.PortfolioDiagnostics;
import java.time.*;
import java.util.*;
import static com.example.analyzeproject.application.service.ForecastProtocol.map;

/** Descriptive diagnostics of frozen, complete batches; never regenerates historical tickets. */
public final class AssemblyExperimentReport {
    public static final String VERSION = "assembly-diagnostics-v1";
    private static final Set<String> METHODS = Set.of("logistic_no_feedback", "logistic_coverage", "logistic_concentrated", "logistic_hybrid", "logistic_history_assembly");
    private AssemblyExperimentReport() {}

    public static Map<String,Object> project(List<Map<String,Object>> forecasts, List<Map<String,Object>> events,
                                             String category, Instant now) {
        Map<Object,Map<String,Object>> latest = new HashMap<>();
        events.forEach(e -> latest.put(e.get("forecastId"), e));
        Map<String,List<Map<String,Object>>> batches = new TreeMap<>();
        forecasts.stream().filter(f -> category.equals(f.get("category"))).forEach(f ->
                batches.computeIfAbsent(f.get("labModel") + "|" + f.get("targetDate"), k -> new ArrayList<>()).add(f));
        Map<String,List<Map<String,Object>>> cohorts = new TreeMap<>();
        Map<String,List<Map<String,Object>>> paired = new TreeMap<>();
        Map<String,Integer> excluded = new TreeMap<>();
        for (var batch : batches.values()) {
            var first = batch.get(0);
            var date = LocalDate.parse((String) first.get("targetDate"));
            if (now.isBefore(date.atTime(19,0).atZone(ForecastProtocol.ZONE).toInstant())) continue;
            if (!AiLabService.completeBatch(batch) || batch.stream().map(AssemblyExperimentReport::cohort).distinct().count() != 1) {
                excluded.merge("INCOMPLETE_OR_AMBIGUOUS", 1, Integer::sum); continue;
            }
            int max = "POWER".equals(category) ? 55 : 45;
            var event = latest.get(first.get("id"));
            var actual = event == null ? null : numbers(event.get("actualNumbers"), max, 6);
            if (actual == null || event.get("resultFingerprint") == null || batch.stream().anyMatch(f -> {
                var e = latest.get(f.get("id")); var ticket = numbers(f.get("numbers"), max, 6);
                var otherActual = e == null ? null : numbers(e.get("actualNumbers"), max, 6);
                return ticket == null || e == null || !"SETTLED".equals(e.get("status"))
                        || otherActual == null || !new HashSet<>(actual).equals(new HashSet<>(otherActual))
                        || !Objects.equals(event.get("resultFingerprint"), e.get("resultFingerprint"))
                        || !(e.get("matched") instanceof Number n) || n.doubleValue() != hits(ticket, actual);
            })) { excluded.merge("UNSETTLED_OR_INCONSISTENT", 1, Integer::sum); continue; }
            var ordered = batch.stream().sorted(Comparator.comparingInt(f -> ((Number)f.get("slot")).intValue())).toList();
            var tickets = ordered.stream().map(f -> numbers(f.get("numbers"), max, 6)).toList();
            if (tickets.stream().map(t -> t.stream().sorted().toList()).distinct().count()!=5) {
                excluded.merge("INCOMPLETE_OR_AMBIGUOUS", 1, Integer::sum); continue;
            }
            var ranking = ranking(ordered.get(0), max);
            var row = PortfolioDiagnostics.measure(tickets, actual, ranking);
            row.putAll(map("targetDate", date.toString(), "actualNumbers", actual, "tickets", tickets,
                    "selectionEvidence",ordered.stream().map(f -> f.get("selectionEvidence")).toList(),
                    "ticketMatches", tickets.stream().map(t -> hits(t, actual)).toList(),
                    "historyHash", first.get("historyHash"), "resultFingerprint", event.get("resultFingerprint"),
                    "cohort", cohort(first), "model", first.get("labModel"), "modelVersion", first.get("modelVersion")));
            cohorts.computeIfAbsent(cohort(first), k -> new ArrayList<>()).add(row);
            // Pair only identical pre-draw inputs, score ordering, scorer settings and code revision.
            if (METHODS.contains(first.get("labModel")) && !ranking.isEmpty()
                    && first.get("historyHash") != null && first.get("codeVersion") != null && first.get("modelVersion") != null
                    && first.get("configuration") instanceof Map<?,?> configuration) {
                Map<Object,Object> scorer = new LinkedHashMap<>(configuration);
                for (String key : List.of("concentrationPolicy", "coveragePolicy", "generatorPolicy", "historyAssemblyPolicy")) scorer.remove(key);
                String key = ForecastProtocol.hash(List.of(category, date.toString(), first.get("modelVersion"),
                        first.get("codeVersion"), first.get("historyHash"), ranking, canonical(scorer), event.get("resultFingerprint")));
                paired.computeIfAbsent(key, k -> new ArrayList<>()).add(row);
            }
        }
        List<Map<String,Object>> reports = new ArrayList<>();
        for (var entry : cohorts.entrySet()) {
            var first = entry.getValue().get(0);
            reports.add(map("cohort", entry.getKey(), "cohortTag", tag(entry.getKey()), "model", first.get("model"), "modelVersion", first.get("modelVersion"),
                    "summary", summarize(entry.getValue()), "timeline", entry.getValue().stream()
                            .sorted(Comparator.comparing(r -> (String)r.get("targetDate"), Comparator.reverseOrder())).toList()));
        }
        Map<String,List<List<Map<String,Object>>>> comparisons = new TreeMap<>();
        for (var candidates : paired.values()) {
            var sorted = candidates.stream().sorted(Comparator.comparing(r -> (String)r.get("model"))).toList();
            for (int a=0; a<sorted.size(); a++) for (int b=a+1; b<sorted.size(); b++) {
                var left = sorted.get(a); var right = sorted.get(b);
                comparisons.computeIfAbsent(left.get("cohort") + "::" + right.get("cohort"), k -> new ArrayList<>()).add(List.of(left,right));
            }
        }
        List<Map<String,Object>> pairs = new ArrayList<>();
        for (var entry : comparisons.entrySet()) {
            var samples = entry.getValue(); var first = samples.get(0);
            var left = summarize(samples.stream().map(s -> s.get(0)).toList());
            var right = summarize(samples.stream().map(s -> s.get(1)).toList());
            pairs.add(map("key", entry.getKey(), "leftModel", first.get(0).get("model"), "rightModel", first.get(1).get("model"),
                    "leftCohort", first.get(0).get("cohort"), "rightCohort", first.get(1).get("cohort"),
                    "leftTag", tag((String)first.get(0).get("cohort")), "rightTag", tag((String)first.get(1).get("cohort")),
                    "pairedDraws", samples.size(), "left", left, "right", right,
                    "targetDates", samples.stream().map(s -> s.get(0).get("targetDate")).toList(),
                    "leftBetterDraws", samples.stream().filter(s -> integer(s.get(0),"bestTicketHits") > integer(s.get(1),"bestTicketHits")).count(),
                    "rightBetterDraws", samples.stream().filter(s -> integer(s.get(1),"bestTicketHits") > integer(s.get(0),"bestTicketHits")).count()));
        }
        return map("version", VERSION, "category", category, "budget", 5, "evidenceType", "PROSPECTIVE_FROZEN",
                "automaticPromotion", false, "excludedBatches", excluded, "cohorts", reports, "comparisons", pairs);
    }

    /** Also used for development replay; its caller supplies the evidence label. */
    public static Map<String,Object> summarize(List<Map<String,Object>> rows) {
        return summarize(rows,5);
    }
    public static Map<String,Object> summarize(List<Map<String,Object>> rows,int budget) {
        int n = rows.size();
        List<Map<String,Object>> levels = new ArrayList<>();
        for (int threshold : List.of(3,4,5)) {
            int opportunities = (int)rows.stream().filter(r -> integer(r,"unionHits") >= threshold).count();
            int successes = (int)rows.stream().filter(r -> integer(r,"bestTicketHits") >= threshold).count();
            levels.add(map("threshold", threshold, "opportunityDraws", opportunities, "hitDraws", successes,
                    "missedDraws", opportunities-successes, "drawPercent", percent(successes,n),
                    "conversionPercent", percent(successes,opportunities),
                    "drawInterval95", PredictionBenchmark.wilson(successes,n),
                    "conversionInterval95", PredictionBenchmark.wilson(successes,opportunities)));
        }
        return map("evaluatedDraws", n, "evaluatedTickets", n*budget, "levels", levels,
                "averageUniqueNumbers", average(rows,"uniqueNumberCount"), "averageUnionHits", average(rows,"unionHits"),
                "averageBestTicketHits", average(rows,"bestTicketHits"), "averageAssemblyGap", average(rows,"assemblyGap"),
                "unionHistogram", histogram(rows,"unionHits"), "bestTicketHistogram", histogram(rows,"bestTicketHits"),
                "minimumUniqueNumbers", rows.stream().mapToInt(r -> integer(r,"uniqueNumberCount")).min().orElse(0),
                "maximumUniqueNumbers", rows.stream().mapToInt(r -> integer(r,"uniqueNumberCount")).max().orElse(0));
    }
    private static int[] histogram(List<Map<String,Object>> rows,String key) {
        int[] result = new int[7]; rows.forEach(r -> result[integer(r,key)]++); return result;
    }
    private static Double average(List<Map<String,Object>> rows,String key) {
        return rows.isEmpty() ? null : rows.stream().mapToInt(r -> integer(r,key)).average().orElseThrow();
    }
    private static Double percent(int hits,int total) { return total==0 ? null : 100.0*hits/total; }
    private static int integer(Map<String,Object> row,String key) { return ((Number)row.get(key)).intValue(); }
    private static int hits(List<Integer> ticket,List<Integer> actual) { return (int)ticket.stream().filter(actual::contains).count(); }
    private static String tag(String cohort) { return ForecastProtocol.hash(cohort).substring(0,8); }
    private static String cohort(Map<String,Object> f) {
        return String.join("|", List.of("category","labModel","modelVersion","codeVersion","configurationHash").stream()
                .map(k -> Objects.toString(f.get(k))).toList());
    }
    private static List<Integer> numbers(Object value,int max,int size) {
        if (!(value instanceof List<?> list) || list.size()!=size) return null;
        List<Integer> result = new ArrayList<>();
        for (Object item : list) {
            if (!(item instanceof Number n) || n.doubleValue()!=n.intValue() || n.intValue()<1 || n.intValue()>max) return null;
            result.add(n.intValue());
        }
        return new HashSet<>(result).size()==size ? result : null;
    }
    private static List<Integer> ranking(Map<String,Object> f,int max) {
        var result = f.get("explanation") instanceof Map<?,?> e ? numbers(e.get("ranking"),max,max) : null;
        return result==null ? List.of() : result;
    }
    private static Object canonical(Object value) {
        if (value instanceof Map<?,?> values) {
            Map<String,Object> sorted=new TreeMap<>(); values.forEach((k,v)->sorted.put(k.toString(),canonical(v))); return sorted;
        }
        if (value instanceof List<?> values) return values.stream().map(AssemblyExperimentReport::canonical).toList();
        return value;
    }
}
