package com.example.analyzeproject.application.service;

import com.example.analyzeproject.application.port.out.LotteryNumberRepository;
import com.example.analyzeproject.domain.model.LotteryNumber;
import com.example.analyzeproject.domain.service.*;
import com.example.analyzeproject.infrastructure.persistence.jdbc.JdbcAiLabStore;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@EnabledIfEnvironmentVariable(named="WORKSPACE_TEST_JDBC",matches=".+")
class ResearchStorePostgresTest {
    @Test void challengerSnapshotsRetainTheirPoliciesAndHashesAcrossDatabaseReload() throws Exception {
        String schema="study_it_"+UUID.randomUUID().toString().replace("-","");
        String url=System.getenv("WORKSPACE_TEST_JDBC"),user=System.getenv().getOrDefault("WORKSPACE_TEST_USER","workspace_test");
        var admin=new JdbcTemplate(new DriverManagerDataSource(url,user,""));admin.execute("CREATE SCHEMA "+schema);
        try {
            var ds=new DriverManagerDataSource(url+"?currentSchema="+schema,user,"");
            new ResourceDatabasePopulator(new ClassPathResource("db/migration/V12__add_ai_lab.sql")).execute(ds);
            var tx=new TransactionTemplate(new DataSourceTransactionManager(ds));var jdbc=new JdbcTemplate(ds);
            jdbc.execute(new ClassPathResource("db/migration/V17__add_lab_read_projection.sql").getContentAsString(java.nio.charset.StandardCharsets.UTF_8));
            var store=new JdbcAiLabStore(jdbc);var repository=mock(LotteryNumberRepository.class);
            var rows=new ArrayList<LotteryNumber>();LocalDate date=LocalDate.of(2026,9,30);
            while(date.isBefore(LocalDate.of(2026,10,26))) {
                rows.add(TestDraws.verified(new LotteryNumber(date,"MEGA",List.of(1,2,3,4,5,6),null,null)));
                date=TemporalRelationshipModel.scheduledAfter(date,"MEGA");
            }
            when(repository.findAllByOrderByDrawDateDescCreatedAtDesc()).thenReturn(rows);
            var lab=new AiLabService(store,repository,true,AiLabModel.FeedbackPolicy.defaults(),Clock.fixed(Instant.parse("2026-10-26T10:00:00Z"),ZoneOffset.UTC));
            tx.executeWithoutResult(status->lab.run());
            int modelCount=AiLabModel.MODELS.size()+1; // MEGA also saves its separate hybrid-extra control.
            var first=store.snapshots();assertEquals(modelCount*AiLabModel.BUDGET,first.size());
            first.forEach(f->assertTrue(ForecastProtocol.isProspective(f)));
            String hash=ForecastProtocol.hash(first);tx.executeWithoutResult(status->lab.run());
            assertEquals(hash,ForecastProtocol.hash(new JdbcAiLabStore(jdbc).snapshots()));
            var coverage=first.stream().filter(f->"logistic_coverage".equals(f.get("labModel"))).toList();
            assertEquals(5,coverage.size());assertEquals(5,coverage.stream().map(f->f.get("numbers")).distinct().count());
            assertTrue(((Map<?,?>)coverage.get(0).get("configuration")).containsKey("coveragePolicy"));
            for(String model:List.of("logistic_concentrated","logistic_hybrid")) {
                var batch=first.stream().filter(f->model.equals(f.get("labModel"))).toList();
                assertEquals(5,batch.size());
                assertTrue(((Map<?,?>)batch.get(0).get("configuration")).containsKey("concentrationPolicy"));
            }
            var actual=TestDraws.verified(new LotteryNumber(LocalDate.of(2026,10,28),"MEGA",List.of(1,2,3,7,8,9),null,null));
            tx.executeWithoutResult(status->store.reconcile(List.of(actual),Instant.parse("2026-10-28T13:00:00Z")));
            @SuppressWarnings("unchecked") var events=(List<Map<String,Object>>)store.ledger().get("settlements");
            assertEquals(modelCount*AiLabModel.BUDGET,events.stream().filter(e->"SETTLED".equals(e.get("status"))).count());
            var compact=store.readOverview("MEGA");assertEquals(first.size(),compact.forecasts().size());
            assertEquals(first.size(),compact.settlements().size());assertTrue(store.readOverview("POWER").forecasts().isEmpty());
            compact.forecasts().forEach(f->{assertTrue(f.prospective());assertFalse(f.data().containsKey("history"));});
            assertEquals(modelCount,compact.forecasts().stream().filter(f->Objects.equals(0,f.data().get("slot")))
                    .filter(f->((Map<?,?>)f.data().get("explanation")).get("ranking") instanceof List<?>).count());
            var readService=new AiLabService(store,repository,false,AiLabModel.FeedbackPolicy.defaults(),Clock.fixed(Instant.parse("2026-10-28T13:00:00Z"),ZoneOffset.UTC));
            assertEquals(ForecastProtocol.hash(AiLabService.evaluate(first,events)),ForecastProtocol.hash(readService.overview("MEGA",0).get("groups")));
            // The prediction page must read the same diagnostics after persistence and a fresh store/service instance.
            var reloadedStore=new JdbcAiLabStore(jdbc);
            var reloadedService=new AiLabService(reloadedStore,repository,false,AiLabModel.FeedbackPolicy.defaults(),Clock.fixed(Instant.parse("2026-10-28T13:00:00Z"),ZoneOffset.UTC));
            var assembly=AssemblyExperimentReport.project(first,events,"MEGA",Instant.parse("2026-10-28T13:00:00Z"));
            assertEquals(ForecastProtocol.hash(assembly),ForecastProtocol.hash(reloadedService.predictions("MEGA").get("assemblyExperiment")));
            assertEquals(10,((List<?>)assembly.get("comparisons")).size());
            var persistedEvidence=compact.forecasts().stream().filter(f->HistoricalPortfolio.MODEL.equals(f.data().get("labModel"))).toList();
            assertEquals(5,persistedEvidence.size());
            persistedEvidence.forEach(f->assertEquals(6,((List<?>)((Map<?,?>)f.data().get("selectionEvidence")).get("numbers")).size()));
            tx.executeWithoutResult(status->store.reconcile(List.of(actual),Instant.parse("2026-10-28T13:00:00Z")));
            assertEquals(events.size(),((List<?>)store.ledger().get("settlements")).size());
            var corrected=TestDraws.verified(new LotteryNumber(actual.getDrawDate(),"MEGA",List.of(2,3,4,8,9,10),null,null));
            corrected.setCreatedAt(actual.getCreatedAt().plusSeconds(1));
            tx.executeWithoutResult(status->store.reconcile(List.of(actual,corrected),Instant.parse("2026-10-28T13:00:00Z")));
            var current=store.readOverview("MEGA");assertEquals(first.size(),current.settlements().size());
            current.settlements().forEach(e->assertEquals(DrawQuality.fingerprint(corrected),e.get("resultFingerprint")));
            // Disabling capture still withdraws results and invalidates the shared cached view immediately.
            tx.executeWithoutResult(status->readService.run());
            @SuppressWarnings("unchecked") var groups=(List<Map<String,Object>>)readService.overview("MEGA",0).get("groups");
            groups.forEach(g->assertEquals(0,g.get("evaluatedDraws")));
            assertEquals(hash,ForecastProtocol.hash(store.snapshots()));
            int count=((List<?>)store.ledger().get("settlements")).size();
            tx.executeWithoutResult(status->readService.run());assertEquals(count,((List<?>)store.ledger().get("settlements")).size());
            var invalid=new LinkedHashMap<>(first.stream().filter(f->"logistic".equals(f.get("labModel"))).findFirst().orElseThrow());
            invalid.put("id","MEGA:2026-11-01:lab-logistic-0");invalid.put("targetDate","2026-11-01");invalid.put("historyHash","invalid-legacy-hash");
            jdbc.update("INSERT INTO ai_lab_snapshots(id,snapshot_json) VALUES (?,?)",invalid.get("id"),new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(invalid));
            var bounded=tx.execute(status->store.feedbackSnapshots("MEGA",LocalDate.of(2026,11,8),1,Instant.parse("2026-11-07T10:00:00Z")));
            assertEquals(5,bounded.size());bounded.forEach(f->assertEquals("2026-10-28",f.get("targetDate")));
            assertEquals(1,store.readOverview("MEGA").forecasts().stream().filter(f->!f.prospective()).count());
        } finally { admin.execute("DROP SCHEMA "+schema+" CASCADE"); }
    }
}
