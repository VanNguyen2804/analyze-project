import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnChanges,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, finalize, takeUntil } from 'rxjs';
import {
  AssemblySummary,
  HistoricalNumberEvidence,
  LabPredictions,
} from '../../../core/models/forecast.model';
import { LotteryCategory } from '../../../core/models/lottery-category.model';
import { ForecastApiService } from '../../../core/services/forecast-api.service';
import { ResearchPanelComponent } from '../../forecasts/research-panel/research-panel.component';

@Component({
  selector: 'app-assembly-experiment',
  imports: [DatePipe, DecimalPipe, ResearchPanelComponent],
  templateUrl: './assembly-experiment.component.html',
  styleUrl: './assembly-experiment.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssemblyExperimentComponent implements OnChanges {
  readonly category = input.required<LotteryCategory>();
  readonly now = input(Date.now());
  readonly predictions = input<LabPredictions | null>(null);
  readonly captured = output<void>();
  readonly running = signal(false);
  readonly message = signal('');
  readonly model = signal('');
  readonly missedOnly = signal(false);
  readonly data = computed(() =>
    this.predictions()?.category === this.category() ? this.predictions() : null,
  );
  readonly report = computed(() => this.data()?.assemblyExperiment);
  readonly models = computed(() => [
    ...new Set((this.report()?.cohorts ?? []).map((c) => c.model)),
  ]);
  readonly cohorts = computed(() =>
    (this.report()?.cohorts ?? []).filter((c) => !this.model() || c.model === this.model()),
  );
  readonly experiments = computed(() =>
    (this.data()?.groups ?? [])
      .filter(
        (g) =>
          [
            'logistic_no_feedback',
            'logistic_coverage',
            'logistic_concentrated',
            'logistic_hybrid',
            'logistic_hybrid_extra',
            'logistic_history_assembly',
          ].includes(g.model) &&
          g.targetDate === this.data()?.targetDate &&
          Date.parse(`${g.targetDate}T18:00:00+07:00`) > this.now(),
      )
      .sort(
        (a, b) =>
          Number(b.model === 'logistic_history_assembly') -
          Number(a.model === 'logistic_history_assembly'),
      ),
  );
  readonly exclusions = computed(() =>
    Object.values(this.report()?.excludedBatches ?? {}).reduce((a, b) => a + b, 0),
  );
  private readonly api = inject(ForecastApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly cancel = new Subject<void>();
  private previousCategory?: LotteryCategory;
  ngOnChanges() {
    if (this.previousCategory === this.category()) return;
    this.previousCategory = this.category();
    this.cancel.next();
    this.message.set('');
    this.model.set('');
    this.missedOnly.set(false);
  }
  capture() {
    if (this.running()) return;
    this.running.set(true);
    this.message.set('');
    this.api
      .runLab()
      .pipe(
        takeUntil(this.cancel),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.running.set(false)),
      )
      .subscribe({
        next: (result) => {
          const outcomes = result.outcomes?.filter((o) => o.category === this.category()) ?? [];
          const failed = outcomes.filter((o) => o.status === 'NOT_SAVED');
          this.message.set(
            failed.length
              ? failed.map((o) => o.message ?? 'Chưa chốt được bộ thử nghiệm.').join(' ')
              : result.status === 'BUSY'
                ? 'AI Lab đang chạy; hãy tải lại sau.'
                : result.status === 'CAPTURE_DISABLED'
                  ? 'Tạo dự đoán đang tắt; chỉ đối soát các bộ đã lưu.'
                  : 'Đã kiểm tra chốt và đối soát. Chỉ bộ đọc lại bên dưới mới được tính là đã lưu.',
          );
          this.captured.emit();
        },
        error: () =>
          this.message.set(
            'Chưa xác nhận hoàn tất. Hãy tải lại để kiểm tra bộ đã lưu trước khi thử lại.',
          ),
      });
  }
  level(summary: AssemblySummary, threshold: number) {
    return summary.levels.find((l) => l.threshold === threshold);
  }
  name(model: string) {
    return (
      (
        {
          logistic_history_assembly: 'Ghép theo bằng chứng lịch sử · không lấy mẫu ngẫu nhiên',
          logistic_no_feedback: 'Logistic · ghép gốc (đối chứng)',
          logistic_coverage: 'Logistic · phủ rộng',
          logistic_concentrated: 'Logistic · tập trung',
          logistic_hybrid: 'Logistic · kết hợp',
          logistic_hybrid_extra: 'Phủ rộng bổ sung (nhóm riêng)',
          logistic: 'Logistic có phản hồi',
          logistic_feedback_coverage: 'Logistic phản hồi · phủ rộng',
          recency: 'Tần suất suy giảm',
          shrunk_frequency: 'Tần suất làm trơn',
          consensus: 'Đồng thuận',
        } as Record<string, string>
      )[model] ?? model
    );
  }
  numberReason(item: HistoricalNumberEvidence) {
    const names: Record<string, string> = {
      frequency: 'Tần suất toàn bộ lịch sử',
      recent10: 'Tần suất 10 kỳ gần nhất',
      decay10: 'Tần suất có trọng số gần đây',
      gap30: 'Khoảng vắng',
    };
    const strongest = Object.entries(item.contributions).sort((a, b) => b[1] - a[1])[0];
    if (!strongest || strongest[1] <= 0)
      return 'Chưa có đóng góp dương từ các tín hiệu; số này được ghép theo tổng điểm mô hình và quan hệ cặp.';
    return `${names[strongest[0]] ?? strongest[0]} đóng góp dương lớn nhất vào điểm mô hình. Hạng ${item.rank} theo điểm trước kỳ quay.`;
  }
  async copy(numbers: number[]) {
    try {
      await navigator.clipboard.writeText(numbers.map((n) => String(n).padStart(2, '0')).join(' '));
      this.message.set('Đã sao chép sáu số.');
    } catch {
      this.message.set('Chưa sao chép được. Bạn có thể chọn dãy số để sao chép thủ công.');
    }
  }
  download() {
    const report = this.report();
    if (!report) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `assembly-${this.category()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }
}
