import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ExperimentalTicketsComponent } from './experimental-tickets/experimental-tickets.component';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, TimeoutError, catchError, exhaustMap, merge, of, switchMap, tap } from 'rxjs';
import { CategoryService } from '../../core/services/category.service';
import { ForecastApiService } from '../../core/services/forecast-api.service';
import {
  LabPredictionPerformance,
  LabPredictions,
  LabTicketPriority,
  LabPredictionGroup,
} from '../../core/models/forecast.model';

@Component({
  selector: 'app-prediction',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink, ExperimentalTicketsComponent],
  templateUrl: './prediction.component.html',
  styleUrl: './prediction.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PredictionComponent {
  private readonly categories = inject(CategoryService);
  private readonly api = inject(ForecastApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  private retryTimeout?: ReturnType<typeof setTimeout>;
  private readonly response = signal<LabPredictions | null>(null);
  private readonly now = signal(Date.now());
  readonly category = this.categories.category;
  readonly loading = signal(true);
  readonly error = signal('');
  readonly selectedPriority = signal<LabTicketPriority | null>(null);
  readonly selectedModel = signal('');
  readonly expandedGroup = signal<string | null>(null);
  prioritizedTickets(group: LabPredictionGroup) {
    return [...group.tickets].sort(
      (a, b) => (this.priority(group, a.id)?.rank ?? 99) - (this.priority(group, b.id)?.rank ?? 99),
    );
  }
  priority(group: LabPredictionGroup, id: string) {
    return group.ticketPriorities?.find((item) => item.ticketId === id);
  }
  priorityReason(item: LabTicketPriority) {
    const hits = this.level(item.performance, 3)?.drawHits ?? 0;
    const n = item.performance.evaluatedDraws;
    if (!n) return 'Chưa có kỳ đã đối soát để đánh giá dãy này.';
    return hits >= 2
      ? 'Đã khớp ≥3 số lặp lại; thứ tự xét cả tỷ lệ và cỡ mẫu.'
      : hits === 1
        ? 'Đã khớp ≥3 số một kỳ; được xếp trước dãy chưa trúng.'
        : 'Chưa ghi nhận kỳ khớp ≥3 số; ưu tiên thấp hơn dãy đã khớp.';
  }
  readonly copyMessage = signal('');
  readonly view = computed(() => {
    const value = this.response();
    return value?.category === this.category() ? value : null;
  });
  readonly groups = computed(() => {
    const groups = (this.view()?.groups ?? []).filter(
      (group) =>
        ['recency', 'shrunk_frequency'].includes(group.model) &&
        group.targetDate === this.view()?.targetDate &&
        Date.parse(`${group.targetDate}T18:00:00+07:00`) > this.now(),
    );
    return groups.sort(
      (a, b) => Number(this.isFeatured(b.model)) - Number(this.isFeatured(a.model)),
    );
  });
  readonly featuredModel = computed(
    () => this.groups().find((group) => this.isFeatured(group.model))?.model,
  );
  readonly ticketCount = computed(() =>
    this.groups().reduce((sum, group) => sum + group.tickets.length, 0),
  );

  constructor() {
    this.destroy.onDestroy(() => this.clearRetry());
    toObservable(this.category)
      .pipe(
        tap(() => {
          this.clearRetry();
          this.loading.set(true);
          this.response.set(null);
          this.expandedGroup.set(null);
          this.error.set('');
          this.copyMessage.set('');
        }),
        switchMap((category) =>
          merge(of(undefined), this.reload).pipe(
            tap(() => this.now.set(Date.now())),
            exhaustMap(() => {
              this.loading.set(true);
              this.error.set('');
              return this.api.labPredictions(category).pipe(
                tap((value) => {
                  if (value.category !== category) throw new Error('Loại xổ số không khớp.');
                  this.response.set(value);
                  this.now.set(Date.now());
                  this.error.set('');
                  this.loading.set(false);
                  this.clearRetry();
                }),
                catchError((error: unknown) => {
                  this.loading.set(false);
                  this.clearRetry();
                  if (error instanceof HttpErrorResponse || error instanceof TimeoutError) {
                    this.error.set('Chưa kết nối được máy chủ. Trang sẽ tự thử lại sau 30 giây.');
                    this.retryTimeout = setTimeout(() => this.reload.next(), 30_000);
                  } else {
                    this.error.set('Chưa tải được dự đoán AI Lab. Hãy thử lại sau ít giây.');
                  }
                  return EMPTY;
                }),
              );
            }),
          ),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe();
  }

  selectCategory(category: string) {
    this.categories.setCategory(category);
  }
  refresh() {
    this.clearRetry();
    this.reload.next();
  }
  private clearRetry() {
    if (this.retryTimeout) clearTimeout(this.retryTimeout);
    this.retryTimeout = undefined;
  }
  level(performance: LabPredictionPerformance, threshold: number) {
    return performance.levels.find((level) => level.threshold === threshold);
  }
  isExperiment(model: string) {
    return ['logistic_concentrated', 'logistic_hybrid', 'logistic_hybrid_extra'].includes(model);
  }
  isFeatured(model: string) {
    return model === 'consensus';
  }
  name(model: string) {
    return (
      (
        {
          consensus: 'Tổng hợp đa thuật toán',
          logistic: 'Logistic Regression',
          logistic_no_feedback: 'Logistic không feedback',
          logistic_feedback_coverage: 'Logistic học phản hồi + độ phủ',
          logistic_coverage: 'Logistic + ghép vé độ phủ',
          logistic_hybrid: 'Logistic ghép kết hợp',
          shrunk_frequency: 'Tần suất làm trơn',
          recency: 'Tần suất suy giảm theo thời gian',
        } as Record<string, string>
      )[model] ?? model
    );
  }
  async copyTicket(numbers: number[]) {
    this.copyMessage.set('');
    try {
      await navigator.clipboard.writeText(
        numbers.map((number) => String(number).padStart(2, '0')).join(' - '),
      );
      this.copyMessage.set('Đã sao chép dãy số.');
    } catch {
      this.copyMessage.set('Chưa sao chép được. Vui lòng chọn và sao chép dãy số trực tiếp.');
    }
  }
}
