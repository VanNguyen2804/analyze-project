package com.example.analyzeproject.domain.service;

import com.example.analyzeproject.domain.model.LotteryNumber;
import java.util.*;

/** Fixed-policy experiment: enumerate historical top-K combinations, with no sampling or seed. */
public final class HistoricalPortfolio {
    public static final String MODEL = "logistic_history_assembly";
    public static final String VERSION = "historical-assembly-v1";
    public record Policy(int topK,double pairPrior,double pairWeight,double overlapPenalty) {
        public Policy {
            if(topK<7||topK>16||!Double.isFinite(pairPrior)||pairPrior<=0||!Double.isFinite(pairWeight)||pairWeight<0||pairWeight>1
                    ||!Double.isFinite(overlapPenalty)||overlapPenalty<0||overlapPenalty>1)throw new IllegalArgumentException("Invalid historical assembly policy");
        }
        public static Policy defaults(){return new Policy(12,32,.15,.10);}
    }
    public record NumberEvidence(int number,int rank,int historicalCount,int trainingDraws,int recentCount,int recentDraws,
                                 int gapDraws,double decayedFrequency,double modelScore,Map<String,Double> contributions) {}
    public record PairEvidence(List<Integer> numbers,int historicalCount,int trainingDraws,double smoothedLift) {}
    public record TicketEvidence(String version,String trainingFrom,String trainingThrough,int trainingDraws,int candidateNumbers,
                                 double selectionScore,double numberScore,double pairScore,double overlapCost,
                                 List<NumberEvidence> numbers,List<PairEvidence> strongestPairs) {}
    public record Selection(List<List<Integer>> tickets,List<TicketEvidence> evidence) {}
    private HistoricalPortfolio() {}

    public static Selection select(List<LotteryNumber> input,String category,AiLabModel.Fit fit,int budget,Policy policy) {
        if(!Set.of("MEGA","POWER").contains(category)||budget<1||budget>5)throw new IllegalArgumentException("Invalid category or budget");
        int max="POWER".equals(category)?55:45;
        var rows=DrawQuality.history(input).stream().filter(r->category.equals(r.getCategory())).sorted(Comparator.comparing(LotteryNumber::getDrawDate)).toList();
        if(rows.isEmpty()||fit.scores().length!=max+1||fit.features().length!=max+1||fit.weights().length!=5)
            throw new IllegalArgumentException("Historical model evidence required");
        for(int n=1;n<=max;n++)if(!Double.isFinite(fit.scores()[n])||fit.scores()[n]<0||fit.scores()[n]>1)
            throw new IllegalArgumentException("Invalid model score");
        var ranking=java.util.stream.IntStream.rangeClosed(1,max).boxed().sorted(Comparator.<Integer>comparingDouble(n->fit.scores()[n]).reversed().thenComparingInt(n->n)).toList();
        int[][] pairCounts=new int[max+1][max+1];int[] counts=new int[max+1],recent=new int[max+1],last=new int[max+1];Arrays.fill(last,-1);
        for(int t=0;t<rows.size();t++)for(int a:rows.get(t).getNumbers()) {
            counts[a]++;last[a]=t;if(t>=rows.size()-10)recent[a]++;
            for(int b:rows.get(t).getNumbers())if(a<b)pairCounts[a][b]++;
        }
        double baseline=30.0/(max*(max-1));double[][] lifts=new double[max+1][max+1];
        for(int a=1;a<=max;a++)for(int b=a+1;b<=max;b++)lifts[a][b]=((pairCounts[a][b]+policy.pairPrior()*baseline)/(rows.size()+policy.pairPrior()))/baseline;
        Map<Integer,NumberEvidence> numbers=new HashMap<>();String[] names={"frequency","recent10","decay10","gap30"};
        for(int rank=0;rank<ranking.size();rank++) {
            int n=ranking.get(rank);Map<String,Double> contributions=new LinkedHashMap<>();
            for(int j=1;j<5;j++)contributions.put(names[j-1],fit.weights()[j]*fit.features()[n][j]);
            numbers.put(n,new NumberEvidence(n,rank+1,counts[n],rows.size(),recent[n],Math.min(10,rows.size()),
                    last[n]<0?rows.size():rows.size()-1-last[n],fit.features()[n][3],fit.scores()[n],contributions));
        }
        List<List<Integer>> candidates=new ArrayList<>();combinations(ranking.subList(0,policy.topK()),0,new ArrayList<>(),candidates);
        List<List<Integer>> tickets=new ArrayList<>();List<TicketEvidence> evidence=new ArrayList<>();
        while(tickets.size()<budget) {
            if(Thread.currentThread().isInterrupted())throw new IllegalStateException("Historical assembly interrupted");
            List<Integer> best=null;double bestScore=Double.NEGATIVE_INFINITY,bestNumber=0,bestPair=0,bestCost=0;
            for(var ticket:candidates) {
                if(tickets.contains(ticket))continue;
                double unary=ticket.stream().mapToDouble(n->fit.scores()[n]/(6.0/max)).average().orElseThrow();
                double pair=0;for(int a=0;a<6;a++)for(int b=a+1;b<6;b++)pair+=Math.tanh(Math.log(lifts[ticket.get(a)][ticket.get(b)]))/15;
                double overlap=0;for(var previous:tickets){long common=ticket.stream().filter(previous::contains).count();overlap+=common*common/36.0;}
                double cost=tickets.isEmpty()?0:policy.overlapPenalty()*overlap/tickets.size();double score=unary+policy.pairWeight()*pair-cost;
                if(score>bestScore+1e-12){best=ticket;bestScore=score;bestNumber=unary;bestPair=pair;bestCost=cost;}
            }
            if(best==null)throw new IllegalStateException("Insufficient historical candidates");
            List<PairEvidence> pairs=new ArrayList<>();for(int a=0;a<6;a++)for(int b=a+1;b<6;b++){
                int n=best.get(a),m=best.get(b);pairs.add(new PairEvidence(List.of(n,m),pairCounts[n][m],rows.size(),lifts[n][m]));
            }
            pairs.sort(Comparator.comparingDouble(PairEvidence::smoothedLift).reversed().thenComparing(p->p.numbers().get(0)).thenComparing(p->p.numbers().get(1)));
            tickets.add(best);evidence.add(new TicketEvidence(VERSION,rows.get(0).getDrawDate().toString(),rows.get(rows.size()-1).getDrawDate().toString(),
                    rows.size(),policy.topK(),bestScore,bestNumber,bestPair,bestCost,best.stream().map(numbers::get).toList(),pairs.subList(0,3)));
        }
        return new Selection(List.copyOf(tickets),List.copyOf(evidence));
    }
    private static void combinations(List<Integer> pool,int start,List<Integer> chosen,List<List<Integer>> result) {
        if(chosen.size()==6){result.add(chosen.stream().sorted().toList());return;}
        for(int i=start;i<=pool.size()-(6-chosen.size());i++){chosen.add(pool.get(i));combinations(pool,i+1,chosen,result);chosen.remove(chosen.size()-1);}
    }
}
