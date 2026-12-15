package com.example.analyzeproject.application.service;

import com.example.analyzeproject.domain.model.LotteryNumber;
import com.example.analyzeproject.domain.service.*;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import java.util.stream.IntStream;
import static org.junit.jupiter.api.Assertions.*;

class HistoricalPortfolioTest {
    private List<LotteryNumber> history(String category,int count) {
        List<LotteryNumber> rows=new ArrayList<>();int max=category.equals("POWER")?55:45;
        LocalDate date=LocalDate.of(2026,8,2);
        for(int t=0;t<count;t++) {
            int offset=t*3;var numbers=IntStream.range(0,6).map(j->1+(offset+j)%max).boxed().toList();
            rows.add(TestDraws.verified(new LotteryNumber(date,category,numbers,null,null)));date=TemporalRelationshipModel.scheduledAfter(date,category);
        }
        return rows;
    }
    @Test void deterministicEvidenceUsesOnlyHistoricalCountsAndLearnedContributions() {
        for(String category:List.of("MEGA","POWER")) {
            var rows=history(category,25);var fit=AiLabModel.fit(rows,category,"logistic_no_feedback");
            var selected=HistoricalPortfolio.select(rows,category,fit,5,HistoricalPortfolio.Policy.defaults());
            Collections.reverse(rows);
            assertEquals(selected,HistoricalPortfolio.select(rows,category,fit,5,HistoricalPortfolio.Policy.defaults()));
            var top=PredictionExplanation.ranking(fit.scores()).subList(0,12);
            assertEquals(5,new HashSet<>(selected.tickets()).size());
            for(int i=0;i<5;i++) {
                var ticket=selected.tickets().get(i);assertEquals(6,new HashSet<>(ticket).size());assertTrue(top.containsAll(ticket));
                var evidence=selected.evidence().get(i);assertEquals(25,evidence.trainingDraws());
                assertEquals(rows.stream().map(LotteryNumber::getDrawDate).max(LocalDate::compareTo).orElseThrow().toString(),evidence.trainingThrough());
                assertEquals(evidence.numberScore()+.15*evidence.pairScore()-evidence.overlapCost(),evidence.selectionScore(),1e-12);
                for(var n:evidence.numbers()) {
                    assertEquals(rows.stream().filter(r->r.getNumbers().contains(n.number())).count(),n.historicalCount());
                    double logit=fit.weights()[0]+n.contributions().values().stream().mapToDouble(v->v).sum();
                    assertEquals(1/(1+Math.exp(-logit)),n.modelScore(),1e-12);
                    assertEquals(fit.features()[n.number()][3],n.decayedFrequency(),1e-12);
                }
                for(var p:evidence.strongestPairs()) {
                    long count=rows.stream().filter(r->r.getNumbers().containsAll(p.numbers())).count();assertEquals(count,p.historicalCount());
                    double baseline=30.0/((fit.scores().length-1)*(fit.scores().length-2));
                    assertEquals((count+32*baseline)/(25+32)/baseline,p.smoothedLift(),1e-12);
                }
            }
        }
    }
    @Test void pairHistoryChangesAssemblyEvenWhenMarginalScoresAreTied() {
        var first=history("MEGA",20);first.forEach(r->{r.setNumbers(List.of(1,2,3,4,5,6));TestDraws.verified(r);});
        var fit=AiLabModel.fit(first,"MEGA","logistic_no_feedback");
        var uniform=new double[46];Arrays.fill(uniform,6.0/45);uniform[0]=0;
        var tied=new AiLabModel.Fit(uniform,fit.features(),fit.weights());
        var a=HistoricalPortfolio.select(first,"MEGA",tied,5,HistoricalPortfolio.Policy.defaults());
        assertEquals(List.of(1,2,3,4,5,6),a.tickets().get(0));
        first.forEach(r->{r.setNumbers(List.of(7,8,9,10,11,12));TestDraws.verified(r);});
        var b=HistoricalPortfolio.select(first,"MEGA",tied,5,HistoricalPortfolio.Policy.defaults());
        assertEquals(List.of(7,8,9,10,11,12),b.tickets().get(0));assertNotEquals(a.tickets(),b.tickets());
    }
    @Test void oldEvidenceDoesNotChangeWhenLaterOutcomesAreReadAndInvalidDataIsRejected() {
        var rows=history("MEGA",15);var fit=AiLabModel.fit(rows,"MEGA","logistic_no_feedback");
        var saved=HistoricalPortfolio.select(rows,"MEGA",fit,3,HistoricalPortfolio.Policy.defaults());String hash=ForecastProtocol.hash(saved);
        rows.get(rows.size()-1).setNumbers(List.of(30,31,32,33,34,35));
        assertEquals(hash,ForecastProtocol.hash(saved));assertEquals(3,saved.evidence().size());
        assertThrows(IllegalArgumentException.class,()->HistoricalPortfolio.select(List.of(),"MEGA",fit,5,HistoricalPortfolio.Policy.defaults()));
        assertThrows(IllegalArgumentException.class,()->new HistoricalPortfolio.Policy(12,Double.NaN,.15,.1));
    }
}
