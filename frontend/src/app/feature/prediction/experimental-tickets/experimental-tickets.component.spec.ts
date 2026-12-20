import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { ForecastApiService } from '../../../core/services/forecast-api.service';
import { LabTicket } from '../../../core/models/forecast.model';
import { ExperimentalTicketsComponent } from './experimental-tickets.component';

describe('Experimental prediction tickets', () => {
  it('shows higher historical three-number rates first without polling again', fakeAsync(() => {
    const rows: LabTicket[] = [
      {
        id: 'low',
        model: 'logistic_concentrated',
        cohort: 'low',
        targetDate: '2099-11-13',
        createdAt: '',
        numbers: [1, 2, 3, 4, 5, 6],
      },
      {
        id: 'high',
        model: 'logistic_hybrid',
        cohort: 'high',
        targetDate: '2099-11-13',
        createdAt: '',
        numbers: [7, 8, 9, 10, 11, 12],
      },
    ];
    const api = { labExperiments: jasmine.createSpy().and.returnValue(of(rows)) };
    TestBed.configureTestingModule({ providers: [{ provide: ForecastApiService, useValue: api }] });
    const fixture = TestBed.createComponent(ExperimentalTicketsComponent);
    fixture.componentRef.setInput('predictions', [
      {
        model: 'logistic_concentrated',
        cohort: 'low',
        targetDate: '2099-11-13',
        performance: {
          evaluatedDraws: 10,
          evaluatedTickets: 50,
          hitTickets: 2,
          bestMatched: 3,
          latestHitDate: null,
          levels: [{ threshold: 3, drawHits: 1, drawPercent: 10 }],
        },
      },
      {
        model: 'logistic_hybrid',
        cohort: 'high',
        targetDate: '2099-11-13',
        performance: {
          evaluatedDraws: 10,
          evaluatedTickets: 50,
          hitTickets: 5,
          bestMatched: 3,
          latestHitDate: null,
          levels: [{ threshold: 3, drawHits: 4, drawPercent: 40 }],
        },
      },
    ]);
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    const groups = fixture.nativeElement.querySelectorAll('.group');
    expect(groups[0].textContent).toContain('40%');
    expect(groups[1].textContent).toContain('10%');
    tick(120_000);
    expect(api.labExperiments).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));
  it('renders saved tickets with a separate experiment label and clears category requests', fakeAsync(() => {
    const mega = new Subject<LabTicket[]>();
    const power = new Subject<LabTicket[]>();
    const api = {
      labExperiments: jasmine
        .createSpy()
        .and.callFake((category: string) => (category === 'MEGA' ? mega : power)),
    };
    TestBed.configureTestingModule({ providers: [{ provide: ForecastApiService, useValue: api }] });
    const fixture = TestBed.createComponent(ExperimentalTicketsComponent);
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Đang tải vé thử nghiệm');
    expect(fixture.nativeElement.textContent).not.toContain('Chưa có bộ vé');
    mega.next([
      {
        id: 'saved',
        model: 'logistic_concentrated',
        cohort: 'focused',
        targetDate: '2026-11-18',
        createdAt: '2026-11-15T13:00:00Z',
        numbers: [1, 2, 3, 4, 5, 6],
      },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.experiment')).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('.numbers span').length).toBe(6);
    expect(fixture.nativeElement.querySelector('summary').textContent).toContain('Vé thử nghiệm');
    expect(fixture.nativeElement.querySelector('details').open).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Chưa có thống kê đối soát');
    fixture.componentRef.setInput('predictions', [
      {
        model: 'logistic_concentrated',
        cohort: 'focused',
        targetDate: '2026-11-18',
        performance: {
          evaluatedDraws: 2,
          evaluatedTickets: 10,
          hitTickets: 1,
          bestMatched: 3,
          levels: [{ threshold: 3, drawHits: 1, drawPercent: 50 }],
        },
      },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('1/2 kỳ có vé khớp ≥3 số');
    expect(fixture.nativeElement.textContent).toContain('1/10 vé khớp ≥3 số');
    fixture.componentRef.setInput('category', 'POWER');
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    expect(fixture.componentInstance.rows()).toEqual([]);
    mega.next([
      {
        id: 'late',
        model: 'logistic_concentrated',
        targetDate: '2026-11-18',
        createdAt: '',
        numbers: [1, 2, 3, 4, 5, 6],
      },
    ]);
    expect(fixture.componentInstance.rows()).toEqual([]);
    power.next([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Chưa có bộ vé');
    fixture.destroy();
  }));
});
