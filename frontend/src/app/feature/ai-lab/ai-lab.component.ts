import { ForecastApiService } from '../../core/services/forecast-api.service';
import { LotteryCategory } from '../../core/models/lottery-category.model';
import { LabGroup, LabOverview, LabTicket } from '../../core/models/forecast.model';
import {
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, distinctUntilChanged, finalize, switchMap, timer } from 'rxjs';
import { AnalyzeService } from '../../core/services/analyze.service';
import { LabProgressComponent } from './lab-progress/lab-progress.component';
import { BackendReadinessService } from '../../core/services/backend-readiness.service';
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-ai-lab',
  standalone: true,
  imports: [DatePipe, LabProgressComponent],
  templateUrl: './ai-lab.component.html',
  styleUrl: './ai-lab.component.css',
})
export class AiLabComponent implements OnInit {
  readonly backend = inject(BackendReadinessService);
  readonly category = signal<LotteryCategory>('MEGA');
  readonly page = signal(0);
  readonly count = signal(1);
  showMore() { if (!this.busy()) { this.count.update(n => n + 1); this.load(); } }
  readonly activeSection = signal('models');
  readonly sections = [
    { id: 'models', label: 'Mô hình' },
    { id: 'history', label: 'Lịch sử vé' },
    { id: 'guide', label: 'Hướng dẫn' },
  ];
  readonly data = signal<LabOverview | undefined>(undefined);
  readonly busy = signal(false);
  readonly mutating = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  private readonly destroy = inject(DestroyRef);

  private readonly analyze = inject(AnalyzeService);
  private readonly requests = new Subject<{
    category: LotteryCategory;
    page: number;
  }>();
  private readonly api = inject(ForecastApiService);
  ngOnInit() {
    this.requests
      .pipe(
        switchMap((query) => {
          this.busy.set(true);
          this.error.set('');
          return this.api.labOverview(query.category, query.page, this.count()).pipe(
            catchError(() => {
              this.error.set('Không tải được phòng thử nghiệm. Hãy thử tải lại.');
              return EMPTY;
            }),
            finalize(() => {
              this.busy.set(false);
            }),
          );
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((data) => {
        this.data.set(data);
      });
    this.analyze.currentCategory$
      .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroy))
      .subscribe((category) => {
        this.category.set(category === 'POWER' ? 'POWER' : 'MEGA');
        this.page.set(0);
        this.count.set(1);
        this.data.set(undefined);
        this.load();
      });
    timer(60000, 60000)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => {
        if (!document.hidden && !this.busy() && !this.mutating() && !this.error()) this.load();
      });
  }
  load() {
    this.requests.next({ category: this.category(), page: this.page() });
  }
  select(category: string) {
    if (!this.mutating()) this.analyze.setCategory(category);
  }
  changePage(delta: number) {
    if (!this.busy() && !this.mutating()) {
      this.page.update((value) => value + delta);
      this.load();
    }
  }
  run() {
    if (this.busy() || this.mutating()) return;
    this.mutating.set(true);
    this.error.set('');
    this.message.set('');
    this.api
      .runLab()
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.mutating.set(false);
        }),
      )
      .subscribe({
        next: (result) => {
          this.message.set(
            result.status === 'BUSY'
              ? 'Tác vụ đang chạy, hãy chờ lượt cập nhật tiếp theo.'
              : 'Đã kiểm tra chốt kỳ tiếp theo và đối soát. Xem trạng thái lưu bên dưới.',
          );
          this.load();
        },
        error: () => this.error.set('Không hoàn tất thao tác. Hãy thử lại sau.'),
      });
  }
  name(model: string) {
    if (model === 'logistic_history_assembly')
      return 'Thử nghiệm ghép theo bằng chứng lịch sử (không ngẫu nhiên)';
    if (model === 'logistic_concentrated') return 'Thử nghiệm ghép tập trung · top 12';
    if (model === 'consensus') return 'Tổng hợp đa thuật toán';
    if (model === 'logistic_hybrid') return 'Thử nghiệm kết hợp · tập trung và phủ rộng';
    if (model === 'logistic_hybrid_extra') return 'Ghép kết hợp · Phủ rộng bổ sung';
    if (model === 'logistic_feedback_coverage') return 'Logistic + feedback + độ phủ';
    if (model === 'shrunk_frequency') return 'Tần suất làm trơn (prior 16 kỳ)';
    if (model === 'logistic_coverage') return 'Logistic + ghép vé độ phủ (không feedback)';
    if (model === 'logistic_no_feedback') return 'Logistic không feedback';
    return model === 'logistic'
      ? 'Logistic Regression (học máy)'
      : 'Tần suất suy giảm theo thời gian';
  }
  stageName(group: LabGroup) {
    if (group.status === 'VALIDATION_CANDIDATE') return 'Ứng viên cần xác nhận';
    if (!group.progress?.evaluatedTickets) return 'Chờ dữ liệu đối soát';
    return `Đã ghi nhận ${group.progress.bestTicketMatched} số / vé`;
  }
  percent(value: number | null | undefined) {
    return value == null ? 'Chưa có' : `${value.toFixed(1)}%`;
  }
  progress(value: number | null | undefined) {
    return Math.min(100, Math.max(0, value ?? 0));
  }
  statusName(status: string) {
    return (
      (
        {
          NOT_RUN: 'Chưa chạy',
          COMPLETED: 'Đã hoàn tất',
          SUCCESS: 'Thành công',
          BUSY: 'Đang xử lý',
          ERROR: 'Có lỗi',
          FAILED: 'Chưa hoàn tất',
          SAVED: 'Đã lưu',
          CAPTURED: 'Đã chốt',
          SETTLED: 'Đã đối soát',
          SKIPPED: 'Đã bỏ qua',
          DISABLED: 'Đã tắt',
        } as Record<string, string>
      )[status] ?? status
    );
  }
  matched(row: LabTicket, number: number) {
    return (
      row.settlement?.status === 'SETTLED' && (row.settlement.actualNumbers ?? []).includes(number)
    );
  }
  readonly pages = computed(() => Math.max(1, Math.ceil((this.data()?.totalRows ?? 0) / 50)));
}
