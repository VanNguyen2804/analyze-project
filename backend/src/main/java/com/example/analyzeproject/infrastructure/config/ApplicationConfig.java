package com.example.analyzeproject.infrastructure.config;

import com.example.analyzeproject.application.port.out.*;
import com.example.analyzeproject.application.service.*;
import com.example.analyzeproject.infrastructure.persistence.TransactionalDrawAnalysisService;
import com.example.analyzeproject.infrastructure.persistence.DrawReportCache;
import com.example.analyzeproject.infrastructure.persistence.TransactionalLotteryResultImporter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.Clock;

/** Composition root: only the outer layer knows how application ports are wired. */
@Configuration
public class ApplicationConfig {
    @Bean StockService stockService(com.fasterxml.jackson.databind.ObjectMapper json, Clock clock, JdbcTemplate stockJdbc, org.springframework.transaction.PlatformTransactionManager stockTransactions,
            @Value("${stocks.source.enabled:true}") boolean enabled,
            @Value("${stocks.source.price-scale:1000}") double scale,
            @Value("${stocks.source.price-basis:UNKNOWN}") String basis,
            @Value("${stocks.source.verified:false}") boolean verified,
            @Value("${stocks.ml.buy-threshold:0.60}") double buyThreshold,
            @Value("${stocks.ml.sell-threshold:0.60}") double sellThreshold,
            @Value("${stocks.ml.round-trip-cost:0.004}") double cost,
            @Value("${stocks.recommendation.breakout-atr:0.25}") double breakoutAtr,
            @Value("${stocks.recommendation.volume-multiple:1.2}") double volumeMultiple,
            @Value("${stocks.recommendation.stop-atr:1.5}") double stopAtr,
            @Value("${stocks.recommendation.target-atr:3.0}") double targetAtr,
            @Value("${stocks.recommendation.max-buy-rsi:70}") double maxBuyRsi) {
        return new StockService(new com.example.analyzeproject.infrastructure.marketdata.PersistentStockMarketData(new com.example.analyzeproject.infrastructure.marketdata.EntradeStockAdapter(json,clock,enabled,scale,basis,verified),stockJdbc,json,clock,stockTransactions),
                clock,new com.example.analyzeproject.domain.service.stock.StockLearningEngine(buyThreshold,sellThreshold,cost),
                new com.example.analyzeproject.domain.service.stock.StockRecommendationEngine(new com.example.analyzeproject.domain.service.stock.StockRecommendationEngine.Policy(breakoutAtr,volumeMultiple,stopAtr,targetAtr,maxBuyRsi)));
    }
    @Bean StockTradingPolicy stockTradingPolicy(org.springframework.core.env.Environment env) {
        return new StockTradingPolicy(env.getRequiredProperty("stocks.plan.swing-window", Integer.class),env.getRequiredProperty("stocks.plan.long-window", Integer.class),env.getRequiredProperty("stocks.plan.minimum-bars", Integer.class),env.getRequiredProperty("stocks.plan.long-minimum-bars", Integer.class),env.getRequiredProperty("stocks.plan.standard-bars", Integer.class),env.getRequiredProperty("stocks.plan.swing-buy-atr", Double.class),env.getRequiredProperty("stocks.plan.long-buy-atr", Double.class),env.getRequiredProperty("stocks.plan.swing-stop-atr", Double.class),env.getRequiredProperty("stocks.plan.long-stop-atr", Double.class),env.getRequiredProperty("stocks.plan.swing-extension-atr", Double.class),env.getRequiredProperty("stocks.plan.long-extension-atr", Double.class),env.getRequiredProperty("stocks.plan.target-buffer-atr", Double.class),env.getRequiredProperty("stocks.plan.minimum-reward-risk", Double.class),env.getRequiredProperty("stocks.plan.ema-buy-lower-atr", Double.class),env.getRequiredProperty("stocks.plan.swing-ema-stop-atr", Double.class),env.getRequiredProperty("stocks.plan.long-ema-stop-atr", Double.class),env.getRequiredProperty("stocks.plan.ema-first-r", Double.class),env.getRequiredProperty("stocks.plan.swing-ema-second-r", Double.class),env.getRequiredProperty("stocks.plan.long-ema-second-r", Double.class));
    }
    @Bean Clock applicationClock() { return Clock.systemUTC(); }

    @Bean PredictionResearchService predictionResearchService(LotteryNumberRepository draws, ForecastStore forecasts,
            AiLabStore lab, Clock clock, AnalyzeService analyze) {
        return new PredictionResearchService(draws, forecasts, lab, clock, analyze);
    }

    @Bean AnalyzeService analyzeService(LotteryNumberRepository draws, UserTicketRepository tickets,
            AlgorithmHyperparameterRepository parameters, LotteryDeviationVariableRepository deviations) {
        return new AnalyzeService(draws, tickets, parameters, deviations);
    }

    @Bean LotteryNumberService lotteryNumberService(LotteryNumberRepository draws) {
        return new LotteryNumberService(draws);
    }

    @Bean DrawQualityService drawQualityService(LotteryNumberRepository draws) {
        return new DrawQualityService(draws);
    }

    @Bean ForecastService forecastService(AnalyzeService analyze, LotteryNumberRepository draws,
            ForecastStore store, @Value("${forecast.enabled:true}") boolean enabled) {
        return new ForecastService(analyze, draws, store, enabled);
    }

    @Bean AiLabService aiLabService(AiLabStore store, LotteryNumberRepository draws, Clock clock,
            @Value("${ai-lab.enabled:true}") boolean enabled,
            @Value("${ai-lab.feedback.learning-rate:0.05}") double learningRate,
            @Value("${ai-lab.feedback.selected-extra-weight:0.25}") double selectedExtraWeight,
            @Value("${ai-lab.feedback.maximum-draws:60}") int maximumDraws,
            @Value("${ai-lab.challengers.enabled:true}") boolean challengersEnabled) {
        return new AiLabService(store, draws, enabled, new com.example.analyzeproject.domain.service.AiLabModel.FeedbackPolicy(learningRate,selectedExtraWeight,maximumDraws),clock,challengersEnabled);
    }

    @Bean WorkspaceService workspaceService(AnalyzeService analyze, LotteryNumberRepository draws,
            AiLabStore lab, WorkspaceStore workspace, Clock clock) {
        return new WorkspaceService(analyze, draws, lab, workspace, clock);
    }

    @Bean MegaPortfolioService megaPortfolioService(AnalyzeService analyze, LotteryNumberRepository draws,
            MegaPortfolioStore store, ForecastStore forecasts, AiLabStore lab, Clock clock,
            @Value("${mega-portfolio.enabled:true}") boolean enabled) {
        return new MegaPortfolioService(analyze, draws, store, enabled, clock, forecasts, lab);
    }

    @Bean DrawAnalysisService drawAnalysisService(LotteryNumberRepository draws, UserTicketRepository users,
            ForecastStore forecasts, AiLabStore lab, WorkspaceStore workspace, Clock clock, JdbcTemplate jdbc) {
        return new TransactionalDrawAnalysisService(draws, users, forecasts, lab, workspace, clock,
                new DrawReportCache(() -> jdbc.queryForObject("SELECT revision FROM page_job_revision WHERE id=1", Long.class)));
    }

    @Bean LotteryResultImporter lotteryResultImporter(LotteryNumberRepository draws, JdbcTemplate jdbc) {
        return new TransactionalLotteryResultImporter(draws, jdbc);
    }

    @org.springframework.context.annotation.Bean
    public com.example.analyzeproject.application.service.StockTradingPlanService stockTradingPlanService(com.example.analyzeproject.application.service.StockService stocks, com.example.analyzeproject.application.service.StockTradingPolicy policy) {
        return new com.example.analyzeproject.application.service.StockTradingPlanService(stocks, policy);
    }
}
