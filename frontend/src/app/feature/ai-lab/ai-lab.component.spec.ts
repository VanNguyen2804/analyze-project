import { BackendReadinessService } from '../../core/services/backend-readiness.service';
import { of as readyNow } from 'rxjs';
import { TestBed, ComponentFixture, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AiLabComponent } from './ai-lab.component';
import { environment } from '../../../environments/environment';

describe('AI lab', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BackendReadinessService,
          useValue: {
            ready: () => readyNow(undefined),
            waiting: () => false,
            invalidate: () => {},
          },
        },
      ],
    }),
  );
  let fixture: ComponentFixture<AiLabComponent>;
  let http: HttpTestingController;
  const base = `${environment.apiUrl || ''}/api/ai-lab`;
  const payload = {
    budget: 5,
    page: 0,
    enabled: true,
    rows: [],
    groups: [],
    totalRows: 0,
    lastRun: { status: 'NOT_RUN' },
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AiLabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AiLabComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    http.verify({ ignoreCancelled: true });
  });
  it('requests one more group only when asked', () => {
    http.expectOne(base + '/incremental?category=MEGA&page=0&count=1').flush({...payload, hasMore: true});
    fixture.componentInstance.showMore();
    http.expectOne(base + '/incremental?category=MEGA&page=0&count=2').flush({...payload, hasMore: false});
  });
  it('opens models by default and leaves upcoming predictions off the Lab page', () => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush({
      ...payload,
      rows: [],
      highlights: [
        {
          id: 'new',
          model: 'recency',
          targetDate: '2026-11-08',
          numbers: [10, 11, 12, 13, 14, 15],
          pastPerformance: {
            bestMatched: 3,
            hitTickets: 1,
            hitDraws: 1,
            latestHitDate: '2026-10-25',
          },
        },
      ],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#lab-models').hidden).toBeFalse();
    expect(fixture.nativeElement.querySelector('[aria-controls="lab-upcoming"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-lab-highlights')).toBeNull();
  });
  it('loads read-only data and cancels category requests', () => {
    const old = http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`);
    fixture.componentInstance.select('POWER');
    expect(old.cancelled).toBeTrue();
    http.expectOne(`${base}/incremental?category=POWER&page=0&count=1`).flush(payload);
    http.expectNone(`${base}/run?async=true`);
  });
  it('labels the no-feedback control and shows paired probability evidence', () => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush({
      ...payload,
      groups: [
        {
          cohort: 'paired',
          model: 'logistic',
          modelVersion: 'v2',
          savedDraws: 1,
          evaluatedDraws: 1,
          status: 'COLLECTING',
          feedbackComparison: {
            pairedDraws: 1,
            averageMatched: 1,
            noFeedbackAverageMatched: 0.8,
            difference: 0.2,
          },
          probability: {
            evaluatedDraws: 1,
            observations: 45,
            brierScore: 0.12,
            logLoss: 0.4,
            uniformBrierScore: 0.1156,
            uniformLogLoss: 0.3927,
            bins: [{ lower: 0.1, upper: 0.2, count: 45, predicted: 0.14, observed: 6 / 45 }],
          },
        },
      ],
      rows: [
        {
          id: 'control',
          model: 'logistic_no_feedback',
          targetDate: '2026-11-06',
          createdAt: '2026-11-05T01:00:00Z',
          numbers: [1, 2, 3, 4, 5, 6],
        },
      ],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Logistic không feedback');
    expect(fixture.nativeElement.textContent).toContain('0.200');
    expect(fixture.nativeElement.textContent).toContain('0.1200');
    expect(fixture.nativeElement.querySelector('table').textContent).toContain('13.3%');
    expect(
      fixture.nativeElement.querySelector('.model-state').classList.contains('candidate'),
    ).toBeFalse();
  });
  it('prevents duplicate submissions and refreshes after a run', () => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    fixture.componentInstance.run();
    fixture.componentInstance.run();
    const run = http.expectOne(`${base}/run?async=true`);
    expect(run.request.method).toBe('POST');
    run.flush({ status: 'COMPLETED' });
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    expect(fixture.componentInstance.mutating()).toBeFalse();
  });
  it('shows actual matching numbers and keeps unmeasured values empty', () => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush({
      ...payload,
      totalRows: 1,
      rows: [
        {
          id: 'a',
          model: 'logistic',
          targetDate: '2026-10-28',
          createdAt: '2026-10-27T01:00:00Z',
          numbers: [1, 2, 3, 4, 5, 6],
          settlement: { status: 'SETTLED', matched: 3, actualNumbers: [1, 2, 3, 20, 21, 22] },
        },
      ],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.numbers .hit').length).toBe(3);
    expect(fixture.componentInstance.percent(null)).toBe('Chưa có');
  });
  it('refreshes every minute without creating tickets on GET', fakeAsync(() => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    fixture.destroy();
    fixture = TestBed.createComponent(AiLabComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    tick(60000);
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    http.expectNone(`${base}/run?async=true`);
    expect(fixture.componentInstance.data()).toEqual(payload);
    fixture.destroy();
  }));
  it('pauses polling while hidden and times out stalled reads without discarding the displayed data', fakeAsync(() => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    fixture.destroy();
    const hidden = spyOnProperty(document, 'hidden', 'get').and.returnValue(true);
    fixture = TestBed.createComponent(AiLabComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush(payload);
    tick(60000);
    http.expectNone(`${base}/incremental?category=MEGA&page=0&count=1`);
    hidden.and.returnValue(false);
    tick(60000);
    const stalled = http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`);
    tick(180001);
    expect(stalled.cancelled).toBeTrue();
    expect(fixture.componentInstance.busy()).toBeFalse();
    expect(fixture.componentInstance.data()).toEqual(payload);
    expect(fixture.componentInstance.error()).toContain('Không tải');
    http.expectNone(`${base}/run?async=true`);
    fixture.destroy();
  }));
  it('shows an observed two-match stage without promoting it to a validated model', () => {
    http.expectOne(`${base}/incremental?category=MEGA&page=0&count=1`).flush({
      ...payload,
      groups: [
        {
          cohort: 'new-feedback',
          model: 'logistic',
          modelVersion: 'ai-lab-dense-feedback-v2',
          feedbackEnabled: true,
          savedDraws: 2,
          evaluatedDraws: 2,
          status: 'COLLECTING',
          continuous60: false,
          progress: {
            evaluationVersion: 'lab-progress-v1',
            evaluatedTickets: 10,
            totalMatched: 9,
            bestTicketMatched: 2,
            averageMatchedPerTicket: 0.9,
            frequencyAverageMatched: 0.5,
            randomAverageMatched: 0.5,
            recent30AverageMatched: 0.9,
            previous30AverageMatched: null,
            matchHistogram: [2, 7, 1, 0, 0, 0, 0],
            levels: [],
            timeline: [],
          },
        },
      ],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.model-state').textContent).toContain(
      'Đã ghi nhận 2 số / vé',
    );
    expect(
      fixture.nativeElement.querySelector('.model-state').classList.contains('candidate'),
    ).toBeFalse();
    expect(fixture.nativeElement.querySelector('app-lab-progress')).not.toBeNull();
  });
});
