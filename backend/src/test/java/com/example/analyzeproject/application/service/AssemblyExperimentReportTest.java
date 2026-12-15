package com.example.analyzeproject.application.service;

import com.example.analyzeproject.application.dto.AiLabReadView;
import com.example.analyzeproject.application.port.out.*;
import com.example.analyzeproject.domain.service.AiLabModel;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import java.util.stream.IntStream;
import static com.example.analyzeproject.application.service.ForecastProtocol.map;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AssemblyExperimentReportTest {
    private final Instant now=Instant.parse("2026-11-12T13:00:00Z");
    private final List<Integer> actual=List.of(1,2,3,4,5,6);
    private final List<Integer> ranking=IntStream.rangeClosed(1,45).boxed().toList();
    private final List<List<Integer>> spread=List.of(List.of(1,2,10,11,12,13),List.of(3,4,14,15,16,17),
            List.of(5,6,18,19,20,21),List.of(10,11,12,13,14,15),List.of(16,17,18,19,20,21));
    private final List<List<Integer>> focused=List.of(List.of(1,2,3,4,10,11),List.of(3,4,5,6,12,13),
            List.of(1,2,5,6,14,15),List.of(1,3,5,10,12,14),List.of(2,4,6,11,13,15));
    private final List<Map<String,Object>> forecasts=new ArrayList<>(),events=new ArrayList<>();
    private List<Map<String,Object>> batch(String model,String date,List<List<Integer>> tickets) {
        List<Map<String,Object>> batch=new ArrayList<>();
        var configuration=map("budget",5,"feedbackPolicy",Map.of("version","not_applied"),"generatorPolicy",model);
        for(int slot=0;slot<5;slot++) {
            String id=model+":"+date+":"+slot;
            var f=map("id",id,"category","MEGA","labModel",model,"slot",slot,"targetDate",date,
                    "modelVersion","v1","codeVersion","code","historyHash","history-"+date,
                    "configurationHash",ForecastProtocol.hash(configuration),"configuration",configuration,"numbers",tickets.get(slot));
            if(slot==0)f.put("explanation",map("ranking",ranking));
            batch.add(f);forecasts.add(f);
            events.add(map("forecastId",id,"status","SETTLED","actualNumbers",actual,"resultFingerprint","result-"+date,
                    "frequencyMatched",0,"randomMatched",0,"matched",tickets.get(slot).stream().filter(actual::contains).count()));
        }
        return batch;
    }
    private Map<String,Object> report() { return AssemblyExperimentReport.project(forecasts,events,"MEGA",now); }
    @SuppressWarnings("unchecked") private List<Map<String,Object>> list(Map<String,Object> report,String key) { return (List<Map<String,Object>>)report.get(key); }
    @SuppressWarnings("unchecked") private Map<String,Object> summary(Map<String,Object> cohort) { return (Map<String,Object>)cohort.get("summary"); }

    @Test void countsScatteredWinnersPerDrawRatherThanAddingHitsAcrossTickets() {
        batch("logistic_coverage","2026-11-11",spread);
        var cohort=list(report(),"cohorts").get(0);var stats=summary(cohort);
        assertEquals(1,stats.get("evaluatedDraws"));assertEquals(5,stats.get("evaluatedTickets"));
        assertArrayEquals(new int[]{0,0,0,0,0,0,1},(int[])stats.get("unionHistogram"));
        assertArrayEquals(new int[]{0,0,1,0,0,0,0},(int[])stats.get("bestTicketHistogram"));
        assertEquals(18.0,stats.get("averageUniqueNumbers"));
        for(var level:list(stats,"levels")) {
            assertEquals(1,level.get("opportunityDraws"));assertEquals(0,level.get("hitDraws"));
            assertEquals(1,level.get("missedDraws"));assertEquals(0.0,level.get("conversionPercent"));
            assertTrue(((List<Double>)level.get("conversionInterval95")).get(1)>0);
        }
        var draw=list(cohort,"timeline").get(0);assertEquals(6,draw.get("unionHits"));assertEquals(2,draw.get("bestTicketHits"));assertEquals(4,draw.get("assemblyGap"));
    }
    @Test void pairsOnlyIdenticalFrozenInputsAndKeepsCohortsSeparate() {
        batch("logistic_coverage","2026-11-11",spread);batch("logistic_concentrated","2026-11-11",focused);
        var pair=list(report(),"comparisons").get(0);
        assertEquals(1,pair.get("pairedDraws"));assertEquals(1L,pair.get("leftBetterDraws"));
        var stats=(Map<String,Object>)pair.get("left");
        assertEquals(100.0,list(stats,"levels").get(0).get("conversionPercent"));
        assertEquals(0.0,list(stats,"levels").get(2).get("conversionPercent"));
        Collections.reverse(forecasts);assertEquals(ForecastProtocol.hash(pair),ForecastProtocol.hash(list(report(),"comparisons").get(0)));
        for(String key:List.of("historyHash","codeVersion","modelVersion")) {
            var group=forecasts.stream().filter(f->"logistic_concentrated".equals(f.get("labModel"))).toList();
            var value=group.get(0).get(key);group.forEach(f->f.put(key,"different"));
            assertTrue(list(report(),"comparisons").isEmpty(),key);group.forEach(f->f.put(key,value));
        }
        var slot0=forecasts.stream().filter(f->"logistic_concentrated".equals(f.get("labModel"))&&Objects.equals(0,f.get("slot"))).findFirst().orElseThrow();
        var changed=new ArrayList<>(ranking);Collections.swap(changed,0,1);slot0.put("explanation",map("ranking",changed));
        assertTrue(list(report(),"comparisons").isEmpty());
    }
    @Test void rejectsCorruptIncompleteDuplicateWithdrawnAndTooEarlyBatches() {
        var batch=batch("logistic_coverage","2026-11-11",spread);
        events.get(0).put("matched",6);assertTrue(list(report(),"cohorts").isEmpty());events.get(0).put("matched",2);
        events.get(0).put("status","RESULT_UNAVAILABLE");assertTrue(list(report(),"cohorts").isEmpty());events.get(0).put("status","SETTLED");
        forecasts.remove(0);assertTrue(list(report(),"cohorts").isEmpty());forecasts.add(batch.get(0));
        var original=batch.get(1).get("numbers");var duplicate=new ArrayList<>(spread.get(0));Collections.reverse(duplicate);
        batch.get(1).put("numbers",duplicate);assertTrue(list(report(),"cohorts").isEmpty());batch.get(1).put("numbers",original);
        assertEquals(1,list(report(),"cohorts").size());
        assertTrue(list(AssemblyExperimentReport.project(forecasts,events,"MEGA",Instant.parse("2026-11-11T11:59:59Z")),"cohorts").isEmpty());
        assertTrue(list(AssemblyExperimentReport.project(forecasts,events,"POWER",now),"cohorts").isEmpty());
    }
    @Test void latestCorrectionsReplaceOldOutcomesAndNoOpportunityIsNull() {
        batch("logistic_coverage","2026-11-11",spread);
        var corrected=List.of(22,23,24,25,26,27);
        for(var f:forecasts)events.add(map("forecastId",f.get("id"),"status","SETTLED","actualNumbers",corrected,
                "resultFingerprint","correction","matched",0));
        var stats=summary(list(report(),"cohorts").get(0));
        assertEquals(1,stats.get("evaluatedDraws"));
        for(var level:list(stats,"levels")) {
            assertEquals(0,level.get("opportunityDraws"));assertNull(level.get("conversionPercent"));
            assertEquals(List.of(),level.get("conversionInterval95"));assertEquals(0.0,level.get("drawPercent"));
        }
    }
    @Test void serviceReadsReportFromCompactSnapshotProjectionWithoutRunningModels() {
        batch("logistic_coverage","2026-11-11",spread);
        var store=mock(AiLabStore.class);var draws=mock(LotteryNumberRepository.class);
        when(store.readOverview("MEGA")).thenReturn(new AiLabReadView(forecasts.stream().map(f->new AiLabReadView.Snapshot(f,true)).toList(),events));
        var service=new AiLabService(store,draws,false,AiLabModel.FeedbackPolicy.defaults(),Clock.fixed(now,ZoneOffset.UTC));
        var result=service.predictions("MEGA");
        assertEquals(ForecastProtocol.hash(report()),ForecastProtocol.hash(result.get("assemblyExperiment")));
        verify(store).readOverview("MEGA");verifyNoMoreInteractions(store);verifyNoInteractions(draws);
    }
}
