package com.example.analyzeproject.infrastructure.persistence;

import com.example.analyzeproject.application.dto.DrawReport;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import static org.junit.jupiter.api.Assertions.*;

class DrawReportCacheTest {
    private static DrawReport report(String status) {
        return new DrawReport("draw-report-v1", new DrawReport.Context("POWER", "2026-10-29", "temporal_learning", "now"),
                status, null, null, List.of(), null, List.of(), List.of(), List.of(), List.of(), List.of());
    }

    @Test void reusesCompletedReportAndRecomputesAfterPersistedRevisionChanges() {
        AtomicLong revision = new AtomicLong(1);
        AtomicInteger calls = new AtomicInteger();
        DrawReportCache cache = new DrawReportCache(revision::get);
        var first = cache.get("POWER", "", "temporal_learning", "", () -> { calls.incrementAndGet(); return report("SUCCESS"); });
        assertSame(first, cache.get("POWER", "", "temporal_learning", "", () -> { calls.incrementAndGet(); return report("SUCCESS"); }));
        assertEquals(1, calls.get());
        cache.get("POWER", "", "temporal_learning", "another-evidence", () -> { calls.incrementAndGet(); return report("SUCCESS"); });
        assertEquals(2, calls.get());
        revision.incrementAndGet();
        assertNotSame(first, cache.get("POWER", "", "temporal_learning", "", () -> { calls.incrementAndGet(); return report("SUCCESS"); }));
        assertEquals(3, calls.get());
    }

    @Test void pendingReportIsNotCachedAcrossPublicationCutoff() {
        AtomicInteger calls = new AtomicInteger();
        DrawReportCache cache = new DrawReportCache(() -> 1);
        cache.get("POWER", "2026-10-29", "temporal_learning", "", () -> { calls.incrementAndGet(); return report("PENDING"); });
        cache.get("POWER", "2026-10-29", "temporal_learning", "", () -> { calls.incrementAndGet(); return report("SUCCESS"); });
        assertEquals(2, calls.get());
    }
}
