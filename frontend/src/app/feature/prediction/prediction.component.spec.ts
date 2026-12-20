import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BackendReadinessService } from '../../core/services/backend-readiness.service';
import { LabPredictionGroup, LabPredictions } from '../../core/models/forecast.model';
import { PredictionComponent } from './prediction.component';
import { environment } from '../../../environments/environment';

const target = '2099-11-13';
function group(
  model: string,
  percentage: number | null,
  hits: number,
  draws: number,
): LabPredictionGroup {
  return {
    model,
    cohort: model,
    modelVersion: 'v2',
    targetDate: target,
    tickets: [
      {
        id: model,
        model,
        targetDate: target,
        createdAt: '2099-11-11T08:00:00Z',
        numbers: [3, 14, 22, 27, 41, 43],
      },
    ],
    performance: {
      evaluatedDraws: draws,
      evaluatedTickets: draws * 5,
      hitTickets: hits,
      bestMatched: hits ? 3 : 0,
      latestHitDate: null,
      levels: [3, 2, 1].map((threshold) => ({
        threshold,
        drawHits: hits,
        drawPercent: percentage,
      })),
    },
    history: [],
  };
}
function response(
  groups: LabPredictionGroup[],
  category: 'MEGA' | 'POWER' = 'MEGA',
): LabPredictions {
  return { category, targetDate: target, asOf: '2099-11-11T10:00:00Z', groups };
}
describe('AI Lab prediction page', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: BackendReadinessService,
          useValue: { ready: () => of(undefined), invalidate: () => {} },
        },
      ],
    }),
  );
  const endpoint = (category: string) =>
    `${environment.apiUrl || ''}/api/ai-lab/predictions?category=${category}&async=true`;

  it('shows the frozen model ranking behind a suggested replacement', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Đang cập nhật dự đoán chính');
    expect(fixture.nativeElement.textContent).not.toContain('Chưa có dãy AI Lab cho kỳ tới');
    const model = group('recency', 20, 1, 5);
    model.tickets[0].replacementSuggestion = {
      remove: 43,
      add: 1,
      removeRank: 20,
      addRank: 2,
      scoreType: 'uncalibrated_model_score',
      trainingThrough: '2099-11-11',
    };
    http.expectOne(endpoint('MEGA')).flush(response([model]));
    fixture.detectChanges();
    const suggestion = fixture.nativeElement.querySelector('.replacement-suggestion');
    expect(suggestion.textContent).toContain('43 → 01');
    expect(suggestion.textContent).toContain('hạng 2');
    expect(suggestion.textContent).toContain('hạng 20');
    expect(suggestion.textContent).toContain('không phải xác suất trúng');
    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));
  it('shows ranked Lab models with three rates and denominators, without requesting legacy algorithms', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    http
      .expectOne(endpoint('MEGA'))
      .flush(
        response([
          group('logistic_feedback_coverage', 100, 1, 1),
          group('recency', 28.6, 2, 7),
          group('logistic', null, 0, 0),
        ]),
      );
    fixture.detectChanges();
    const cards = fixture.nativeElement.querySelectorAll('.model-card');
    const [selectedCategory, otherCategory] =
      fixture.nativeElement.querySelectorAll('.category-switch button');
    expect(getComputedStyle(selectedCategory).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(getComputedStyle(selectedCategory).color).toBe('rgb(38, 55, 133)');
    expect(getComputedStyle(otherCategory).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(otherCategory).color).toBe('rgb(255, 255, 255)');
    expect(cards.length).toBe(1);
    expect(fixture.nativeElement.querySelector('app-experimental-tickets')).not.toBeNull();
    expect(cards[0].textContent).toContain('28.6%');
    expect(cards[0].textContent).toContain('2/7');
    expect(cards[0].querySelectorAll('.rate').length).toBe(3);
    expect(fixture.nativeElement.querySelector('app-user-desk')).toBeNull();
    http.expectNone((req) => req.method === 'POST' || req.url.includes('/api/analyze'));

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));

  it('keeps loaded predictions visible while a background refresh is pending', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    http.expectOne(endpoint('MEGA')).flush(response([group('recency', 28.6, 2, 7)]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.model-card').length).toBe(1);

    fixture.componentInstance.refresh();
    const pending = http.expectOne(endpoint('MEGA'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.model-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Đang cập nhật dự đoán chính');
    pending.flush(response([group('recency', 28.6, 2, 7)]));

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));

  it('opens the selected slot history and closes the popup', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    const model = group('shrunk_frequency', 50, 2, 4);
    model.tickets.unshift({ ...model.tickets[0], id: 'lower-priority' });
    model.ticketPriorities = [
      {
        ticketId: 'shrunk_frequency',
        slot: 2,
        rank: 1,
        performance: model.performance,
        timeline: [
          {
            targetDate: '2026-11-11',
            numbers: [1, 2, 3, 7, 8, 9],
            actualNumbers: [1, 2, 3, 4, 5, 6],
            matched: 3,
            modelVersion: 'v1',
          },
        ],
      },
    ];
    http.expectOne(endpoint('MEGA')).flush(response([model, group('recency', 75, 3, 4)]));
    fixture.detectChanges();
    const firstCard = fixture.nativeElement.querySelector('.model-card');
    expect(firstCard.querySelectorAll('.ticket').length).toBe(1);
    expect(firstCard.querySelector('.priority-stat').textContent).toContain('Riêng vị trí dãy 3');
    fixture.nativeElement.querySelector('.history-trigger').click();
    fixture.detectChanges();
    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector('dialog');
    expect(dialog.open).toBeTrue();
    expect(dialog.textContent).toContain('3/6');
    expect(dialog.textContent).toContain('v1');
    (dialog.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.open).toBeFalse();

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));

  it('cancels the previous category and clears its tickets before loading POWER', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    const previous = http.expectOne(endpoint('MEGA'));
    fixture.componentInstance.selectCategory('POWER');
    fixture.detectChanges();
    tick(0);
    expect(previous.cancelled).toBeTrue();
    expect(fixture.nativeElement.querySelectorAll('.ticket').length).toBe(0);
    http.expectOne(endpoint('POWER')).flush(response([], 'POWER'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('AI Lab');

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify({ ignoreCancelled: true });
  }));

  it('rejects mismatched categories, supports retry and hides expired tickets', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    http.expectOne(endpoint('MEGA')).flush(response([group('recency', 100, 1, 1)], 'POWER'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.ticket').length).toBe(0);
    fixture.componentInstance.refresh();
    const expired = group('recency', 100, 1, 1);
    expired.targetDate = '2020-11-13';
    http
      .expectOne(endpoint('MEGA'))
      .flush({ ...response([expired]), targetDate: expired.targetDate });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.ticket').length).toBe(0);

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));

  it('retries after a cold-start failure and shows tickets without a page reload', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    http.expectOne(endpoint('MEGA')).flush({}, { status: 503, statusText: 'Starting' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('tự thử lại sau 30 giây');
    tick(30_000);
    http.expectOne(endpoint('MEGA')).flush(response([group('recency', 20, 1, 5)]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.model-card').length).toBe(1);
    expect(fixture.nativeElement.textContent).not.toContain('tự thử lại sau 30 giây');

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));

  it('loads once and does not request predictions again after a minute', fakeAsync(() => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(0);
    expect(fixture.nativeElement.querySelector('.loading-spinner')).not.toBeNull();
    http.expectOne(endpoint('MEGA')).flush(response([group('recency', 20, 1, 5)]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.loading-spinner')).toBeNull();
    tick(120_000);
    http.expectNone(endpoint('MEGA'));

    http
      .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
      .forEach((req) => {
        if (!req.cancelled) req.flush([]);
      });
    fixture.destroy();
    http.verify();
  }));

  it('copies the selected Lab ticket and reports success only after completion', async () => {
    const fixture = TestBed.createComponent(PredictionComponent);
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    let complete!: () => void;
    const writeText = jasmine
      .createSpy()
      .and.returnValue(new Promise<void>((resolve) => (complete = resolve)));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      const pending = fixture.componentInstance.copyTicket([3, 14, 22, 27, 41, 43]);
      expect(writeText).toHaveBeenCalledWith('03 - 14 - 22 - 27 - 41 - 43');
      expect(fixture.componentInstance.copyMessage()).toBe('');
      complete();
      await pending;
      expect(fixture.componentInstance.copyMessage()).toContain('sao');
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');

      TestBed.inject(HttpTestingController)
        .match((req) => req.url.endsWith('/api/ai-lab/experiments'))
        .forEach((req) => {
          if (!req.cancelled) req.flush([]);
        });
      fixture.destroy();
    }
  });
});
