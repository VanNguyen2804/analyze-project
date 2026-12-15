import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { BackendReadinessService } from '../../../core/services/backend-readiness.service';
import {
  AssemblyExperiment,
  AssemblySummary,
  LabPredictions,
} from '../../../core/models/forecast.model';
import { AssemblyExperimentComponent } from './assembly-experiment.component';

function summary(): AssemblySummary {
  return {
    evaluatedDraws: 2,
    evaluatedTickets: 10,
    averageUniqueNumbers: 18,
    minimumUniqueNumbers: 18,
    maximumUniqueNumbers: 18,
    averageUnionHits: 4,
    averageBestTicketHits: 1.5,
    averageAssemblyGap: 2.5,
    unionHistogram: [0, 0, 1, 0, 0, 0, 1],
    bestTicketHistogram: [0, 1, 1, 0, 0, 0, 0],
    levels: [3, 4, 5].map((threshold) => ({
      threshold,
      opportunityDraws: 1,
      hitDraws: 0,
      missedDraws: 1,
      drawPercent: 0,
      conversionPercent: 0,
      drawInterval95: [0, 65],
      conversionInterval95: [0, 79],
    })),
  };
}
function predictions(): LabPredictions {
  const report: AssemblyExperiment = {
    version: 'v1',
    category: 'MEGA',
    budget: 5,
    evidenceType: 'PROSPECTIVE_FROZEN',
    automaticPromotion: false,
    excludedBatches: { INCOMPLETE_OR_AMBIGUOUS: 1 },
    comparisons: [],
    cohorts: [
      {
        model: 'logistic_coverage',
        modelVersion: 'v1',
        cohort: 'coverage-v1',
        summary: summary(),
        timeline: [
          {
            targetDate: '2026-11-11',
            actualNumbers: [1, 2, 3, 4, 5, 6],
            tickets: [
              [1, 2, 10, 11, 12, 13],
              [3, 4, 14, 15, 16, 17],
              [5, 6, 18, 19, 20, 21],
              [10, 11, 12, 13, 14, 15],
              [16, 17, 18, 19, 20, 21],
            ],
            ticketMatches: [2, 2, 2, 0, 0],
            unionHits: 6,
            bestTicketHits: 2,
            assemblyGap: 4,
            uniqueNumberCount: 18,
            topKHits: { '12': 6 },
          },
        ],
      },
    ],
  };
  return {
    category: 'MEGA',
    targetDate: '2099-11-13',
    asOf: '2026-11-12T13:00:00Z',
    groups: [],
    assemblyExperiment: report,
  };
}
describe('Assembly experiment diagnostics', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BackendReadinessService,
          useValue: { ready: () => of(undefined), invalidate: () => {} },
        },
      ],
    }),
  );
  it('renders scattered-number evidence, denominators and history without additional requests or fitting', () => {
    const fixture = TestBed.createComponent(AssemblyExperimentComponent);
    fixture.componentRef.setInput('category', 'MEGA');
    fixture.componentRef.setInput('predictions', predictions());
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('2 kỳ / 10 vé');
    expect(text).toContain('Hợp 6/6');
    expect(text).toContain('Vé tốt nhất 2/6');
    expect(text).toContain('Bị rải số');
    expect(text).toContain('0/1');
    expect(text).toContain('Khoảng Wilson');
    expect(fixture.nativeElement.querySelectorAll('.ball.hit').length).toBe(6);
    expect(fixture.nativeElement.querySelector('app-research-panel')).toBeNull();
    TestBed.inject(HttpTestingController).expectNone(() => true);
    fixture.destroy();
  });
  it('shows frozen historical reasons for the new candidate and labels older generators as controls', () => {
    const fixture = TestBed.createComponent(AssemblyExperimentComponent);
    const value = predictions();
    const evidence = {
      version: 'historical-assembly-v1',
      trainingFrom: '2026-09-01',
      trainingThrough: '2026-11-11',
      trainingDraws: 20,
      candidateNumbers: 12,
      selectionScore: 1.1,
      numberScore: 1,
      pairScore: 1,
      overlapCost: 0.05,
      numbers: [1, 2, 3, 4, 5, 6].map((number, i) => ({
        number,
        rank: i + 1,
        historicalCount: 4,
        trainingDraws: 20,
        recentCount: 2,
        recentDraws: 10,
        gapDraws: 1,
        decayedFrequency: 0.2,
        modelScore: 0.13,
        contributions: { frequency: 0.1, recent10: -0.01, decay10: 0.05, gap30: -0.02 },
      })),
      strongestPairs: [
        { numbers: [1, 2], historicalCount: 3, trainingDraws: 20, smoothedLift: 1.2 },
      ],
    };
    const performance = {
      evaluatedDraws: 0,
      evaluatedTickets: 0,
      hitTickets: 0,
      bestMatched: 0,
      latestHitDate: null,
      levels: [],
    };
    value.groups = [
      {
        model: 'logistic_history_assembly',
        cohort: 'new',
        modelVersion: 'v2',
        targetDate: value.targetDate,
        performance,
        history: [],
        tickets: [
          {
            id: 'new-ticket',
            model: 'logistic_history_assembly',
            targetDate: value.targetDate,
            createdAt: '2026-11-12T10:00:00Z',
            numbers: [1, 2, 3, 4, 5, 6],
            selectionEvidence: evidence,
          },
        ],
      },
    ];
    fixture.componentRef.setInput('category', 'MEGA');
    fixture.componentRef.setInput('predictions', value);
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector('.current-batches').textContent;
    expect(text).toContain('Vì sao chọn sáu số này?');
    expect(text).toContain('4/20 kỳ');
    expect(text).toContain('2/10 kỳ');
    expect(text).toContain('Chưa hiệu chuẩn');
    expect(text).toContain('đóng góp dương lớn nhất');
    expect(text).toContain('cùng xuất hiện 3/20 kỳ');
    expect(
      fixture.componentInstance.numberReason({
        ...evidence.numbers[0],
        contributions: { frequency: -0.1 },
      }),
    ).toContain('Chưa có đóng góp dương');
    TestBed.inject(HttpTestingController).expectNone(() => true);
    fixture.destroy();
  });
  it('distinguishes no opportunity from zero conversion and clears old-category results', () => {
    const fixture = TestBed.createComponent(AssemblyExperimentComponent);
    const value = predictions();
    value.assemblyExperiment!.cohorts[0].summary.levels[0].opportunityDraws = 0;
    value.assemblyExperiment!.cohorts[0].summary.levels[0].conversionPercent = null;
    fixture.componentRef.setInput('category', 'MEGA');
    fixture.componentRef.setInput('predictions', value);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Chưa có cơ hội');
    fixture.componentRef.setInput('category', 'POWER');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.cohort')).toBeNull();
    expect(fixture.componentInstance.experiments()).toEqual([]);
    fixture.destroy();
  });
  it('only captures on explicit action, reports failures and cancels result handling on category change', () => {
    const fixture = TestBed.createComponent(AssemblyExperimentComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('category', 'MEGA');
    fixture.detectChanges();
    const refreshed = jasmine.createSpy();
    fixture.componentInstance.captured.subscribe(refreshed);
    fixture.componentInstance.capture();
    fixture.componentInstance.capture();
    const first = http.expectOne((r) => r.url.endsWith('/api/ai-lab/run'));
    expect(first.request.method).toBe('POST');
    first.flush({
      status: 'COMPLETED',
      outcomes: [{ category: 'MEGA', status: 'NOT_SAVED', message: 'HISTORY_NOT_READY' }],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('HISTORY_NOT_READY');
    expect(refreshed).toHaveBeenCalledTimes(1);
    fixture.componentInstance.capture();
    const pending = http.expectOne((r) => r.url.endsWith('/api/ai-lab/run'));
    fixture.componentRef.setInput('category', 'POWER');
    fixture.detectChanges();
    expect(pending.cancelled).toBeTrue();
    expect(fixture.componentInstance.running()).toBeFalse();
    expect(fixture.componentInstance.message()).toBe('');
    fixture.destroy();
    http.verify({ ignoreCancelled: true });
  });
});
