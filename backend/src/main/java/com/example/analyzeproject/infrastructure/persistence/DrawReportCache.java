package com.example.analyzeproject.infrastructure.persistence;

import com.example.analyzeproject.application.dto.DrawReport;
import java.util.LinkedHashMap;
import java.util.Objects;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

/** Small process-local cache. The database revision invalidates completed reports immediately. */
public final class DrawReportCache {
    private static final long TTL_NANOS = 30_000_000_000L;
    private static final int MAX_ENTRIES = 32;
    private record Key(String category, String date, String algorithm, String evidenceId) {}
    private record Entry(DrawReport report, long expiresAt) {}
    private final LongSupplier revision;
    private final LinkedHashMap<Key,Entry> entries = new LinkedHashMap<>(16, 0.75f, true);
    private long cachedRevision = Long.MIN_VALUE;

    public DrawReportCache(LongSupplier revision) { this.revision = revision; }

    public synchronized DrawReport get(String category, String date, String algorithm, String evidenceId,
                                       Supplier<DrawReport> compute) {
        long current = revision.getAsLong();
        if (current != cachedRevision) {
            entries.clear();
            cachedRevision = current;
        }
        Key key = new Key(category, Objects.toString(date, ""), algorithm, Objects.toString(evidenceId, ""));
        Entry hit = entries.get(key);
        if (hit != null && System.nanoTime() < hit.expiresAt()) return hit.report();
        DrawReport report = compute.get();
        if ("SUCCESS".equals(report.status())) {
            entries.put(key, new Entry(report, System.nanoTime() + TTL_NANOS));
            if (entries.size() > MAX_ENTRIES) entries.remove(entries.keySet().iterator().next());
        } else entries.remove(key);
        return report;
    }
}
